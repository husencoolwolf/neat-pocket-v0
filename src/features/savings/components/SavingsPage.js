'use client';

import React, { useEffect, useState } from 'react';
import {
  Row, Col, Card, Button, Progress, Tag, Modal, Form, Input, InputNumber,
  Select, DatePicker, Typography, Space, Popconfirm, App, Tooltip,
  Collapse, Empty,
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, PlusCircleOutlined,
  TrophyOutlined, ClockCircleOutlined, CheckCircleFilled,
} from '@ant-design/icons';
import { useDispatch, useSelector } from 'react-redux';
import dayjs from 'dayjs';
import {
  fetchSavings, createSaving, updateSaving, deleteSaving, addDeposit,
} from '@/store/slices/savingSlice';
import { CURRENCIES, getCurrency, formatCurrency } from '@/lib/currencies';

const { Title, Text } = Typography;
const { Option } = Select;
const { TextArea } = Input;

// ── Goal Form Modal ───────────────────────────────────────────────────────────
const GoalFormModal = ({ open, onClose, editing }) => {
  const [form] = Form.useForm();
  const dispatch = useDispatch();
  const { message } = App.useApp();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      if (editing) {
        form.setFieldsValue({
          name: editing.name,
          description: editing.description,
          targetAmount: editing.targetAmount,
          currency: editing.currency,
          targetDate: editing.targetDate ? dayjs(editing.targetDate) : undefined,
        });
      } else {
        form.resetFields();
      }
    }
  }, [open, editing, form]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      const payload = {
        name: values.name,
        description: values.description,
        targetAmount: values.targetAmount,
        currency: values.currency,
        targetDate: values.targetDate ? values.targetDate.toISOString() : undefined,
      };
      const action = editing
        ? dispatch(updateSaving({ id: editing._id, data: payload }))
        : dispatch(createSaving(payload));
      const result = await action;
      const thunk = editing ? updateSaving : createSaving;
      if (thunk.fulfilled.match(result)) {
        message.success(editing ? 'Goal updated!' : 'Goal created!');
        onClose();
      } else {
        message.error(result.payload?.message || 'Failed to save goal');
      }
    } catch { /* validation */ } finally { setSaving(false); }
  };

  const allCurrencyOptions = CURRENCIES.map(c => ({
    label: `${c.symbol} ${c.code} — ${c.name}`,
    value: c.code,
  }));

  return (
    <Modal
      title={editing ? 'Edit Saving Goal' : 'New Saving Goal'}
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      confirmLoading={saving}
      okText={editing ? 'Save' : 'Create Goal'}
      destroyOnHidden
      width={460}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item name="name" label="Goal Name" rules={[{ required: true, message: 'Enter a name' }]}>
          <Input placeholder='e.g. "Laptop Baru", "Dana Nikahan"' />
        </Form.Item>
        <Form.Item name="description" label="Description (optional)">
          <TextArea rows={2} placeholder="What is this goal for?" />
        </Form.Item>
        <Row gutter={12}>
          <Col span={14}>
            <Form.Item name="targetAmount" label="Target Amount (optional)">
              <InputNumber
                style={{ width: '100%' }}
                min={1}
                placeholder="Leave empty for open-ended savings"
                formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
              />
            </Form.Item>
          </Col>
          <Col span={10}>
            <Form.Item name="currency" label="Currency" rules={[{ required: true }]}>
              <Select showSearch placeholder="IDR" optionFilterProp="label" options={allCurrencyOptions} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="targetDate" label="Target Date (optional)">
          <DatePicker style={{ width: '100%' }} placeholder="When do you want to reach this?" />
        </Form.Item>
      </Form>
    </Modal>
  );
};

// ── Deposit Modal ─────────────────────────────────────────────────────────────
const DepositModal = ({ open, onClose, goal }) => {
  const [form] = Form.useForm();
  const dispatch = useDispatch();
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);

  useEffect(() => { if (open) form.resetFields(); }, [open, form]);

  const handleDeposit = async () => {
    try {
      const values = await form.validateFields();
      setLoading(true);
      const result = await dispatch(addDeposit({
        id: goal._id,
        amount: values.amount,
        note: values.note,
        date: values.date ? values.date.toISOString() : new Date().toISOString(),
      }));
      if (addDeposit.fulfilled.match(result)) {
        message.success(`Added ${formatCurrency(values.amount, goal.currency)} to "${goal.name}"!`);
        onClose();
      } else {
        message.error(result.payload?.message || 'Deposit failed');
      }
    } catch { /* validation */ } finally { setLoading(false); }
  };

  const remaining = (goal?.targetAmount || 0) - (goal?.currentAmount || 0);

  return (
    <Modal
      title={`Add Progress — ${goal?.name}`}
      open={open}
      onCancel={onClose}
      onOk={handleDeposit}
      confirmLoading={loading}
      okText="Add Progress"
      destroyOnHidden
    >
      {goal && (
        <div style={{ marginBottom: 16, padding: '12px', background: '#f5f5f5', borderRadius: 8 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>Remaining to goal</Text>
          <div>
            <Text strong style={{ fontSize: 18 }}>{formatCurrency(Math.max(remaining, 0), goal.currency)}</Text>
          </div>
        </div>
      )}
      <Form form={form} layout="vertical" initialValues={{ date: dayjs() }}>
        <Form.Item name="amount" label="Amount" rules={[{ required: true, type: 'number', min: 1 }]}>
          <InputNumber
            style={{ width: '100%' }}
            min={1}
            placeholder="How much are you saving today?"
            formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
          />
        </Form.Item>
        <Form.Item name="date" label="Date">
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="note" label="Note (optional)">
          <Input placeholder='e.g. "Monthly salary allocation"' />
        </Form.Item>
      </Form>
    </Modal>
  );
};

// ── Saving Goal Card ──────────────────────────────────────────────────────────
const SavingCard = ({ goal, onEdit, onDeposit }) => {
  const dispatch = useDispatch();
  const { message } = App.useApp();
  const hasTarget = goal.targetAmount != null && goal.targetAmount > 0;
  const pct = hasTarget ? Math.min((goal.currentAmount / goal.targetAmount) * 100, 100) : null;
  const isCompleted = hasTarget && (goal.isCompleted || goal.currentAmount >= goal.targetAmount);
  const remaining = hasTarget ? Math.max(goal.targetAmount - goal.currentAmount, 0) : null;
  const daysLeft = goal.targetDate ? dayjs(goal.targetDate).diff(dayjs(), 'day') : null;

  const strokeColor = isCompleted ? '#52c41a' : pct >= 80 ? '#1677ff' : '#1677ff';

  const handleDelete = async () => {
    const result = await dispatch(deleteSaving(goal._id));
    if (deleteSaving.fulfilled.match(result)) message.success('Goal deleted');
    else message.error('Failed to delete goal');
  };

  const deposits = [...(goal.deposits || [])].reverse();

  return (
    <Card
      style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', height: '100%' }}
      actions={[
        <Tooltip title="Add Progress" key="deposit">
          <PlusCircleOutlined
            style={{ color: isCompleted ? '#d9d9d9' : '#1677ff', fontSize: 16 }}
            onClick={() => !isCompleted && onDeposit(goal)}
          />
        </Tooltip>,
        <Tooltip title="Edit" key="edit"><EditOutlined onClick={() => onEdit(goal)} /></Tooltip>,
        <Popconfirm title="Delete this goal?" onConfirm={handleDelete} key="delete">
          <Tooltip title="Delete"><DeleteOutlined style={{ color: '#ff4d4f' }} /></Tooltip>
        </Popconfirm>,
      ]}
    >
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 10 }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <Text strong style={{ fontSize: 15 }}>{goal.name}</Text>
            {goal.description && (
              <div><Text type="secondary" style={{ fontSize: 12 }}>{goal.description}</Text></div>
            )}
            <div style={{ marginTop: 4 }}>
              <Tag style={{ fontSize: 11 }}>{goal.currency}</Tag>
              {isCompleted && <Tag color="success" icon={<CheckCircleFilled />} style={{ fontSize: 11 }}>Completed!</Tag>}
            </div>
          </div>
          {daysLeft !== null && !isCompleted && (
            <Tag
              color={daysLeft < 0 ? 'red' : daysLeft < 30 ? 'orange' : 'default'}
              icon={<ClockCircleOutlined />}
              style={{ fontSize: 11 }}
            >
              {daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`}
            </Tag>
          )}
        </div>

        {/* Progress: circle if has target, simple total if open-ended */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {hasTarget ? (
            <Progress
              type="circle"
              percent={Math.round(pct)}
              size={80}
              strokeColor={isCompleted ? '#52c41a' : '#1677ff'}
              format={p => isCompleted ? <TrophyOutlined style={{ color: '#52c41a', fontSize: 22 }} /> : `${p}%`}
            />
          ) : (
            <div style={{ width: 80, height: 80, borderRadius: '50%', background: '#e6f4ff', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '4px solid #1677ff' }}>
              <PlusCircleOutlined style={{ fontSize: 28, color: '#1677ff' }} />
            </div>
          )}
          <div>
            <div>
              <Text strong style={{ fontSize: 16 }}>{formatCurrency(goal.currentAmount, goal.currency)}</Text>
            </div>
            {hasTarget ? (
              <>
                <Text type="secondary" style={{ fontSize: 12 }}>of {formatCurrency(goal.targetAmount, goal.currency)}</Text>
                {!isCompleted && (
                  <div><Text type="secondary" style={{ fontSize: 11 }}>{formatCurrency(remaining, goal.currency)} remaining</Text></div>
                )}
              </>
            ) : (
              <Text type="secondary" style={{ fontSize: 12 }}>saved (no target)</Text>
            )}
          </div>
        </div>

        {/* Deposit history */}
        {deposits.length > 0 && (
          <Collapse
            ghost
            size="small"
            items={[{
              key: '1',
              label: <Text style={{ fontSize: 12 }} type="secondary">{deposits.length} deposit{deposits.length > 1 ? 's' : ''}</Text>,
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  {deposits.slice(0, 5).map((d, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid #f0f0f0' }}>
                      <div>
                        <Text style={{ fontSize: 12 }} strong>{formatCurrency(d.amount, goal.currency)}</Text>
                        {d.note && <Text type="secondary" style={{ fontSize: 11, marginLeft: 6 }}>{d.note}</Text>}
                      </div>
                      <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(d.date).format('DD MMM YY')}</Text>
                    </div>
                  ))}
                  {deposits.length > 5 && <Text type="secondary" style={{ fontSize: 11 }}>+{deposits.length - 5} more...</Text>}
                </div>
              ),
            }]}
          />
        )}
      </div>
    </Card>
  );
};

// ── Main Savings Page ─────────────────────────────────────────────────────────
const SavingsPage = () => {
  const dispatch = useDispatch();
  const { savings, loading } = useSelector(s => s.savings);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [depositModalOpen, setDepositModalOpen] = useState(false);
  const [depositTarget, setDepositTarget] = useState(null);

  useEffect(() => { dispatch(fetchSavings()); }, [dispatch]);

  const activeGoals = savings.filter(s => !(s.targetAmount > 0 && (s.isCompleted || s.currentAmount >= s.targetAmount)));
  const completedGoals = savings.filter(s => s.targetAmount > 0 && (s.isCompleted || s.currentAmount >= s.targetAmount));

  const handleEdit = (goal) => { setEditingGoal(goal); setGoalModalOpen(true); };
  const handleDeposit = (goal) => { setDepositTarget(goal); setDepositModalOpen(true); };

  return (
    <div style={{ padding: '24px 32px', maxWidth: 1200 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2} style={{ margin: 0 }}>Saving Goals</Title>
          <Text type="secondary">Track progress toward your financial goals</Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingGoal(null); setGoalModalOpen(true); }} size="large">
          New Goal
        </Button>
      </div>

      {/* Active Goals */}
      {activeGoals.length > 0 && (
        <>
          <Text strong style={{ display: 'block', marginBottom: 12, fontSize: 14, color: '#8c8c8c', textTransform: 'uppercase', letterSpacing: 1 }}>
            Active Goals
          </Text>
          <Row gutter={[16, 16]} style={{ marginBottom: 32 }}>
            {activeGoals.map(goal => (
              <Col xs={24} sm={12} lg={8} key={goal._id}>
                <SavingCard goal={goal} onEdit={handleEdit} onDeposit={handleDeposit} />
              </Col>
            ))}
          </Row>
        </>
      )}

      {/* Completed Goals */}
      {completedGoals.length > 0 && (
        <>
          <Text strong style={{ display: 'block', marginBottom: 12, fontSize: 14, color: '#8c8c8c', textTransform: 'uppercase', letterSpacing: 1 }}>
            <TrophyOutlined style={{ color: '#52c41a', marginRight: 6 }} />Completed
          </Text>
          <Row gutter={[16, 16]}>
            {completedGoals.map(goal => (
              <Col xs={24} sm={12} lg={8} key={goal._id}>
                <SavingCard goal={goal} onEdit={handleEdit} onDeposit={handleDeposit} />
              </Col>
            ))}
          </Row>
        </>
      )}

      {/* Empty state */}
      {!loading && savings.length === 0 && (
        <Card style={{ borderRadius: 12, textAlign: 'center', padding: '40px 0' }}>
          <Empty description="No saving goals yet. Click 'New Goal' to start!" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        </Card>
      )}

      {/* Modals */}
      <GoalFormModal
        open={goalModalOpen}
        onClose={() => { setGoalModalOpen(false); setEditingGoal(null); }}
        editing={editingGoal}
      />
      <DepositModal
        open={depositModalOpen}
        onClose={() => { setDepositModalOpen(false); setDepositTarget(null); }}
        goal={depositTarget}
      />
    </div>
  );
};

export default SavingsPage;
