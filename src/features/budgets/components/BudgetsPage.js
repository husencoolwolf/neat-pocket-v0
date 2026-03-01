'use client';

import React, { useEffect, useState } from 'react';
import {
  Row, Col, Card, Button, Progress, Tag, Modal, Form, Input, InputNumber,
  Select, DatePicker, Typography, Space, Alert, Popconfirm, Divider,
  Badge, Switch, App, Tooltip,
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, SwapOutlined,
  BellOutlined, CheckOutlined, WarningOutlined, ReloadOutlined,
} from '@ant-design/icons';
import { useDispatch, useSelector } from 'react-redux';
import dayjs from 'dayjs';
import {
  fetchBudgets, createBudget, updateBudget, deleteBudget,
  renewBudget, transferBudget, fetchNotifications,
} from '@/store/slices/budgetSlice';
import { fetchCategories } from '@/store/slices/categorySlice';
import { fetchWallets } from '@/store/slices/walletSlice';
import { CURRENCIES, getCurrency, formatCurrency } from '@/lib/currencies';

const { Title, Text } = Typography;
const { Option } = Select;
const { RangePicker } = DatePicker;

// ── Helper: status color ──────────────────────────────────────────────────────
const getBudgetStatus = (spent, amount) => {
  const pct = amount > 0 ? (spent / amount) * 100 : 0;
  if (pct > 100) return { status: 'exception', color: '#ff4d4f', label: 'Over budget' };
  if (pct === 100) return { status: 'exception', color: '#faad14', label: 'At limit' };
  if (pct >= 80) return { status: 'active', color: '#faad14', label: 'Near limit' };
  return { status: 'active', color: '#52c41a', label: 'On track' };
};

// ── Recurrence label ─────────────────────────────────────────────────────────
const recurrenceLabel = (r) => {
  if (!r?.enabled) return null;
  return `Every ${r.every} ${r.unit}${r.every > 1 ? 's' : ''}`;
};

// ── Budget Form Modal ─────────────────────────────────────────────────────────
const BudgetFormModal = ({ open, onClose, editing, categories, wallets }) => {
  const [form] = Form.useForm();
  const dispatch = useDispatch();
  const { message } = App.useApp();
  const [recurrenceEnabled, setRecurrenceEnabled] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      if (editing) {
        form.setFieldsValue({
          name: editing.name,
          category: editing.category?._id || editing.category,
          currency: editing.currency,
          amount: editing.amount,
          dateRange: [dayjs(editing.startDate), dayjs(editing.endDate)],
          recurrenceEnabled: editing.recurrence?.enabled,
          recurrenceEvery: editing.recurrence?.every,
          recurrenceUnit: editing.recurrence?.unit,
        });
        setRecurrenceEnabled(editing.recurrence?.enabled || false);
      } else {
        form.resetFields();
        setRecurrenceEnabled(false);
        // Default: current month
        form.setFieldsValue({
          dateRange: [dayjs().startOf('month'), dayjs().endOf('month')],
        });
      }
    }
  }, [open, editing, form]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);

      const payload = {
        name: values.name,
        category: values.category,
        currency: values.currency,
        amount: values.amount,
        startDate: values.dateRange[0].toISOString(),
        endDate: values.dateRange[1].toISOString(),
        recurrence: {
          enabled: recurrenceEnabled,
          every: recurrenceEnabled ? values.recurrenceEvery : undefined,
          unit: recurrenceEnabled ? values.recurrenceUnit : undefined,
        },
      };

      const action = editing
        ? dispatch(updateBudget({ id: editing._id, data: payload }))
        : dispatch(createBudget(payload));

      const result = await action;
      const thunk = editing ? updateBudget : createBudget;

      if (thunk.fulfilled.match(result)) {
        message.success(editing ? 'Budget updated!' : 'Budget created!');
        onClose();
      } else {
        message.error(result.payload?.message || 'Failed to save budget');
      }
    } catch (e) {
      // validation error — do nothing
    } finally {
      setSaving(false);
    }
  };

  // Build category options exactly like AddTransactionForm
  const parentCats = categories.filter(c => !c.parent && !c.parentId);
  const childCats = categories.filter(c => c.parent || c.parentId);
  const categoryOptions = parentCats.map(p => ({
    label: p.name,
    options: [
      { label: `[Parent] ${p.name}`, value: p._id },
      ...childCats
        .filter(c => String(c.parent?._id || c.parent || c.parentId) === String(p._id))
        .map(c => ({ label: c.name, value: c._id })),
    ],
  }));

  // All available currencies (same list as wallet settings)
  const allCurrencyOptions = CURRENCIES.map(c => ({
    label: `${c.symbol} ${c.code} — ${c.name}`,
    value: c.code,
  }));

  return (
    <Modal
      title={editing ? 'Edit Budget' : 'Add Budget'}
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      confirmLoading={saving}
      okText={editing ? 'Save' : 'Create'}
      destroyOnHidden
      width={500}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item name="name" label="Budget Name" rules={[{ required: true, message: 'Please enter a name' }]}>
          <Input placeholder='e.g. "Food March 2026"' />
        </Form.Item>

        <Row gutter={12}>
          <Col span={14}>
            <Form.Item name="category" label="Category" rules={[{ required: true }]}>
              <Select
                showSearch
                placeholder="Search category..."
                optionFilterProp="label"
                options={categoryOptions}
              />
            </Form.Item>
          </Col>
          <Col span={10}>
            <Form.Item name="currency" label="Currency" rules={[{ required: true }]}>
              <Select
                showSearch
                placeholder="e.g. IDR"
                optionFilterProp="label"
                options={allCurrencyOptions}
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="amount" label="Budget Limit" rules={[{ required: true, type: 'number', min: 1 }]}>
          <InputNumber style={{ width: '100%' }} min={1} placeholder="e.g. 2000000" formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} />
        </Form.Item>

        <Form.Item
          name="dateRange"
          label={
            <span>
              Tracking Period
              <span style={{ color: '#8c8c8c', fontWeight: 400, marginLeft: 6, fontSize: 12 }}>
                — transactions within this range count as "spent"
              </span>
            </span>
          }
          rules={[{ required: true, message: 'Please select a period' }]}
        >
          <RangePicker
            style={{ width: '100%' }}
            presets={[
              { label: 'This Month', value: [dayjs().startOf('month'), dayjs().endOf('month')] },
              { label: 'Next Month', value: [dayjs().add(1, 'month').startOf('month'), dayjs().add(1, 'month').endOf('month')] },
              { label: 'This Quarter', value: [dayjs().startOf('quarter'), dayjs().endOf('quarter')] },
              { label: 'This Year', value: [dayjs().startOf('year'), dayjs().endOf('year')] },
            ]}
          />
        </Form.Item>

        <Form.Item label="Repeat automatically">
          <Switch checked={recurrenceEnabled} onChange={setRecurrenceEnabled} /> {recurrenceEnabled ? ' Enabled' : ' Disabled'}
        </Form.Item>

        {recurrenceEnabled && (
          <Row gutter={12}>
            <Col span={10}>
              <Form.Item name="recurrenceEvery" label="Repeat every" rules={[{ required: true, type: 'number', min: 1 }]}>
                <InputNumber min={1} style={{ width: '100%' }} placeholder="1" />
              </Form.Item>
            </Col>
            <Col span={14}>
              <Form.Item name="recurrenceUnit" label="Unit" rules={[{ required: true }]}>
                <Select>
                  <Option value="day">Day(s)</Option>
                  <Option value="week">Week(s)</Option>
                  <Option value="month">Month(s)</Option>
                  <Option value="year">Year(s)</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
        )}
      </Form>
    </Modal>
  );
};

// ── Reallocate (Transfer) Modal ───────────────────────────────────────────────
const ReallocateModal = ({ open, onClose, sourceBudget, budgets }) => {
  const [form] = Form.useForm();
  const dispatch = useDispatch();
  const { message } = App.useApp();
  const [saving, setSaving] = useState(false);

  const sameCurrencyBudgets = budgets.filter(
    b => b.currency === sourceBudget?.currency && b._id !== sourceBudget?._id
  );

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  const handleTransfer = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      const result = await dispatch(transferBudget({
        fromId: sourceBudget._id,
        toId: values.targetBudget,
        amount: values.amount,
      }));

      if (transferBudget.fulfilled.match(result)) {
        message.success('Reallocated successfully!');
        onClose();
      } else {
        message.error(result.payload?.message || 'Transfer failed');
      }
    } catch (e) { /* validation */ }
    finally { setSaving(false); }
  };

  return (
    <Modal
      title={`Reallocate from: ${sourceBudget?.name}`}
      open={open}
      onCancel={onClose}
      onOk={handleTransfer}
      confirmLoading={saving}
      okText="Reallocate"
      destroyOnHidden
    >
      <Alert
        type="info"
        message="This transfers budget from this plan to another plan of the same currency. The total budget remains the same."
        style={{ marginBottom: 16 }}
      />
      <Form form={form} layout="vertical">
        <Form.Item name="targetBudget" label="Transfer to" rules={[{ required: true }]}>
          <Select placeholder="Select target budget">
            {sameCurrencyBudgets.map(b => (
              <Option key={b._id} value={b._id}>
                {b.name} ({formatCurrency(b.amount, b.currency)} available)
              </Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item
          name="amount"
          label={`Amount to transfer (max ${formatCurrency(sourceBudget?.amount || 0, sourceBudget?.currency)})`}
          rules={[{ required: true, type: 'number', min: 1, max: sourceBudget?.amount }]}
        >
          <InputNumber
            style={{ width: '100%' }}
            min={1}
            max={sourceBudget?.amount}
            formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};

// ── Budget Card ───────────────────────────────────────────────────────────────
const BudgetCard = ({ budget, onEdit, onReallocate, onDelete }) => {
  const { message } = App.useApp();
  const dispatch = useDispatch();
  const spent = budget.spent || 0;
  const pct = budget.amount > 0 ? Math.min((spent / budget.amount) * 100, 100) : 0;
  const { status, color, label } = getBudgetStatus(spent, budget.amount);
  const currency = getCurrency(budget.currency);
  const recLabel = recurrenceLabel(budget.recurrence);
  const isOverBudget = spent > budget.amount;

  // Wallet balance warning for this currency
  const walletBalance = budget.walletBalance;
  const hasWalletWarning = walletBalance !== null && budget.amount > walletBalance;

  const handleDelete = async () => {
    const result = await dispatch(deleteBudget(budget._id));
    if (deleteBudget.fulfilled.match(result)) {
      message.success('Budget deleted');
    } else {
      message.error('Failed to delete budget');
    }
  };

  return (
    <Card
      style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', height: '100%' }}
      actions={[
        <Tooltip title="Edit" key="edit"><EditOutlined onClick={() => onEdit(budget)} /></Tooltip>,
        <Tooltip title="Reallocate" key="reallocate"><SwapOutlined onClick={() => onReallocate(budget)} /></Tooltip>,
        <Popconfirm title="Delete this budget?" onConfirm={handleDelete} key="delete">
          <Tooltip title="Delete"><DeleteOutlined style={{ color: '#ff4d4f' }} /></Tooltip>
        </Popconfirm>,
      ]}
    >
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 8 }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <Text strong style={{ fontSize: 15 }}>{budget.name}</Text>
            <div style={{ marginTop: 2 }}>
              <Tag color="blue" style={{ fontSize: 11 }}>
                {budget.category?.name || 'Uncategorized'}
              </Tag>
              <Tag style={{ fontSize: 11 }}>{budget.currency}</Tag>
              {recLabel && <Tag color="purple" style={{ fontSize: 11 }}>{recLabel}</Tag>}
            </div>
          </div>
          <Tag color={isOverBudget ? 'red' : pct >= 80 ? 'orange' : 'green'} style={{ fontSize: 11 }}>
            {label}
          </Tag>
        </div>

        {/* Progress */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>Spent</Text>
            <Text style={{ fontSize: 12 }}>
              <strong style={{ color }}>{formatCurrency(spent, budget.currency)}</strong>
              {' / '}
              {formatCurrency(budget.amount, budget.currency)}
            </Text>
          </div>
          <Progress
            percent={Math.round(pct)}
            status={status}
            strokeColor={color}
            size="small"
            showInfo
          />
        </div>

        {/* Period */}
        <Text type="secondary" style={{ fontSize: 11 }}>
          {dayjs(budget.startDate).format('DD MMM YYYY')} → {dayjs(budget.endDate).format('DD MMM YYYY')}
        </Text>

        {/* Wallet balance warning */}
        {hasWalletWarning && (
          <Alert
            type="warning"
            showIcon
            icon={<WarningOutlined />}
            message={`Wallet balance (${formatCurrency(walletBalance, budget.currency)}) is less than this budget limit`}
            style={{ fontSize: 11, padding: '4px 8px' }}
          />
        )}
      </div>
    </Card>
  );
};

// ── Main Budget Page ─────────────────────────────────────────────────────────
const BudgetsPage = () => {
  const dispatch = useDispatch();
  const { message } = App.useApp();
  const { budgets, notifications, loading } = useSelector(s => s.budgets);
  const { categories } = useSelector(s => s.categories);
  const { wallets } = useSelector(s => s.wallets);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState(null);
  const [reallocateOpen, setReallocateOpen] = useState(false);
  const [reallocateSource, setReallocateSource] = useState(null);

  useEffect(() => {
    dispatch(fetchBudgets());
    dispatch(fetchCategories());
    dispatch(fetchWallets());
    dispatch(fetchNotifications());
  }, [dispatch]);

  const handleEdit = (budget) => { setEditingBudget(budget); setModalOpen(true); };
  const handleAdd = () => { setEditingBudget(null); setModalOpen(true); };
  const handleReallocate = (budget) => { setReallocateSource(budget); setReallocateOpen(true); };

  const handleRenew = async (notification) => {
    const result = await dispatch(renewBudget(notification.budgetId));
    if (renewBudget.fulfilled.match(result)) {
      message.success(`"${notification.budgetName}" renewed for next period!`);
      // Re-fetch to clear notification from list
      dispatch(fetchNotifications());
    } else {
      message.error('Failed to renew budget');
    }
  };

  // Active budgets = endDate >= today
  const today = dayjs();
  const activeBudgets = budgets.filter(b => dayjs(b.endDate).isAfter(today) || dayjs(b.endDate).isSame(today, 'day'));

  return (
    <div style={{ padding: '24px 32px', maxWidth: 1200 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2} style={{ margin: 0 }}>Budgets</Title>
          <Text type="secondary">Track your spending against your plans</Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd} size="large">
          Add Budget
        </Button>
      </div>

      {/* Renewal Notifications */}
      {notifications.length > 0 && (
        <Card
          style={{ marginBottom: 24, borderRadius: 12, borderColor: '#faad14' }}
          title={<Space><BellOutlined style={{ color: '#faad14' }} /> <Text strong>{notifications.length} Budget{notifications.length > 1 ? 's' : ''} need renewal</Text></Space>}
        >
          <div style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 8 }}>
            {notifications.map(n => (
              <div key={n.budgetId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f0f0f0' }}>
                <div>
                  <Text strong>{n.budgetName}</Text>
                  <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>
                    Expired {dayjs(n.expiredAt).format('DD MMM YYYY')} · {recurrenceLabel(n.recurrence)}
                  </Text>
                </div>
                <Button
                  type="primary"
                  size="small"
                  icon={<ReloadOutlined />}
                  onClick={() => handleRenew(n)}
                >
                  Renew
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Active Budgets Grid */}
      {activeBudgets.length === 0 && !loading ? (
        <Card style={{ borderRadius: 12, textAlign: 'center', padding: '40px 0' }}>
          <Text type="secondary">No active budgets. Click "Add Budget" to get started!</Text>
        </Card>
      ) : (
        <Row gutter={[16, 16]}>
          {activeBudgets.map(budget => (
            <Col xs={24} sm={12} lg={8} key={budget._id}>
              <BudgetCard
                budget={budget}
                onEdit={handleEdit}
                onReallocate={handleReallocate}
                onDelete={() => {}}
              />
            </Col>
          ))}
        </Row>
      )}

      {/* Add/Edit Modal */}
      <BudgetFormModal
        open={modalOpen}
        onClose={() => { setModalOpen(false); setEditingBudget(null); }}
        editing={editingBudget}
        categories={categories}
        wallets={wallets}
      />

      {/* Reallocate Modal */}
      <ReallocateModal
        open={reallocateOpen}
        onClose={() => { setReallocateOpen(false); setReallocateSource(null); }}
        sourceBudget={reallocateSource}
        budgets={budgets}
      />
    </div>
  );
};

export default BudgetsPage;
