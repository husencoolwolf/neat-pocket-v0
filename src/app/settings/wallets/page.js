"use client";

import React, { useState, useEffect } from 'react';
import {
  Card, Button, Form, Input, Select, Typography, Space, Tag,
  Divider, Row, Col, message, Spin, Empty, Modal, InputNumber, Popconfirm
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, ArrowLeftOutlined,
  WalletOutlined, DollarOutlined
} from '@ant-design/icons';
import Link from 'next/link';
import useAuth from '@/components/useAuth';
import { CURRENCIES } from '@/lib/currencies';

const { Title, Text } = Typography;

const WalletSettingsPage = () => {
  const { user } = useAuth();
  const [wallets, setWallets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState(null); // null = Add, object = Edit
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user?._id) fetchWallets();
  }, [user?._id]);

  const fetchWallets = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/wallets', { headers: { 'x-user-id': user?._id } });
      const data = await res.json();
      setWallets(data);
    } catch {
      message.error('Failed to load wallets.');
    }
    setLoading(false);
  };

  const openAddDrawer = () => {
    setEditingWallet(null);
    form.resetFields();
    form.setFieldsValue({ currency: 'IDR' });
    setModalOpen(true);
  };

  const openEditDrawer = (wallet) => {
    setEditingWallet(wallet);
    form.setFieldsValue({
      name: wallet.name,
      currency: wallet.currency,
      balance: wallet.balance,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (values) => {
    setSubmitting(true);
    try {
      const url = editingWallet ? `/api/wallets/${editingWallet._id}` : '/api/wallets';
      const method = editingWallet ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', 'x-user-id': user?._id },
        body: JSON.stringify(values),
      });
      if (!res.ok) throw new Error((await res.json()).message);
      message.success(editingWallet ? 'Wallet updated!' : 'Wallet added!');
      setModalOpen(false);
      fetchWallets();
    } catch (e) {
      message.error(e.message || 'Failed to save wallet.');
    }
    setSubmitting(false);
  };

  const handleDelete = async (walletId) => {
    try {
      const res = await fetch(`/api/wallets/${walletId}`, {
        method: 'DELETE',
        headers: { 'x-user-id': user?._id },
      });
      if (!res.ok) throw new Error();
      message.success('Wallet deleted.');
      fetchWallets();
    } catch {
      message.error('Failed to delete wallet.');
    }
  };

  return (
    <div style={{ padding: '32px', maxWidth: '860px', margin: '0 auto' }}>
      <Space style={{ marginBottom: 24 }}>
        <Link href="/settings">
          <Button icon={<ArrowLeftOutlined />} type="text">Back to Settings</Button>
        </Link>
      </Space>

      <Row justify="space-between" align="middle" style={{ marginBottom: 4 }}>
        <Col>
          <Title level={2} style={{ margin: 0 }}>Wallets</Title>
          <Text type="secondary">Manage your payment wallets and balances.</Text>
        </Col>
        <Col>
          <Button type="primary" icon={<PlusOutlined />} onClick={openAddDrawer}>
            Add Wallet
          </Button>
        </Col>
      </Row>

      <Divider />

      <Spin spinning={loading}>
        {wallets.length === 0 ? (
          <Empty description="No wallets yet. Add one to get started." />
        ) : (
          <Row gutter={[16, 16]}>
            {wallets.map(wallet => {
              const currency = CURRENCIES.find(c => c.code === wallet.currency);
              return (
                <Col xs={24} sm={12} key={wallet._id}>
                  <Card
                    style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
                    actions={[
                      <Button key="edit" type="text" icon={<EditOutlined />}
                        onClick={() => openEditDrawer(wallet)}>Edit</Button>,
                      <Popconfirm key="delete" title="Delete this wallet?" onConfirm={() => handleDelete(wallet._id)}
                        okText="Yes" cancelText="No" okButtonProps={{ danger: true }}>
                        <Button type="text" danger icon={<DeleteOutlined />}>Delete</Button>
                      </Popconfirm>
                    ]}
                  >
                    <Space orientation="vertical" style={{ width: '100%' }}>
                      <Space>
                        <div style={{
                          width: 40, height: 40, borderRadius: 10, background: '#e6f4ff',
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                          <WalletOutlined style={{ fontSize: 20, color: '#1677ff' }} />
                        </div>
                        <div>
                          <Text strong style={{ fontSize: 16 }}>{wallet.name}</Text>
                          <div>
                            <Tag color="blue">{wallet.currency}</Tag>
                          </div>
                        </div>
                      </Space>
                      <div style={{ background: '#f5f5f5', borderRadius: 8, padding: '10px 14px' }}>
                        <Text type="secondary" style={{ fontSize: 12 }}>Balance</Text>
                        <div style={{ fontSize: 22, fontWeight: 700, color: wallet.balance >= 0 ? '#52c41a' : '#ff4d4f' }}>
                          {currency?.symbol || ''} {Number(wallet.balance).toLocaleString()}
                        </div>
                      </div>
                    </Space>
                  </Card>
                </Col>
              );
            })}
          </Row>
        )}
      </Spin>

      {/* Add / Edit Modal */}
      <Modal
        title={editingWallet ? `Edit: ${editingWallet.name}` : 'Add New Wallet'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        okText={editingWallet ? 'Save Changes' : 'Add Wallet'}
        confirmLoading={submitting}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item name="name" label="Wallet Name" rules={[{ required: true, message: 'Please enter a name' }]}>
            <Input placeholder="e.g. BCA, GoPay, Cash" />
          </Form.Item>

          <Form.Item name="currency" label="Currency" rules={[{ required: true }]}>
            <Select showSearch optionFilterProp="label"
              options={CURRENCIES.map(c => ({
                label: `${c.symbol}  ${c.code} — ${c.name}`,
                value: c.code,
              }))} />
          </Form.Item>

          <Form.Item name="balance" label={
            <Space>
              <DollarOutlined />
              Current Balance
              {editingWallet && <Text type="secondary" style={{ fontSize: 12 }}>(you can adjust this manually)</Text>}
            </Space>
          } rules={[{ required: false }]}>
            <InputNumber style={{ width: '100%' }} placeholder="0"
              formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
              parser={(v) => v.replace(/,*/g, '')} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default WalletSettingsPage;
