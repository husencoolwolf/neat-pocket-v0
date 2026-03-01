"use client";

import React, { useState, useEffect } from 'react';
import {
  Card, Button, Form, Input, Select, Typography, Space, Tag, List,
  Divider, Row, Col, message, Spin, Empty
} from 'antd';
import { PlusOutlined, FolderOutlined, TagOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import Link from 'next/link';
import useAuth from '@/components/useAuth';

const { Title, Text } = Typography;

const CategorySettingsPage = () => {
  const { user } = useAuth();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();
  const selectedParent = Form.useWatch('parent', form);

  useEffect(() => {
    if (user?._id) fetchCategories();
  }, [user?._id]);

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/categories', { headers: { 'x-user-id': user?._id } });
      const data = await res.json();
      setCategories(data);
    } catch {
      message.error('Failed to load categories.');
    }
    setLoading(false);
  };

  const handleAdd = async (values) => {
    setSubmitting(true);
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': user?._id },
        body: JSON.stringify({
          name: values.name,
          type: values.type,
          parent: values.parent || null,
          isParent: values.parent ? false : true,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).message);
      message.success('Category added!');
      form.resetFields();
      fetchCategories();
    } catch (e) {
      message.error(e.message || 'Failed to add category.');
    }
    setSubmitting(false);
  };

  const parentCategories = categories.filter(c => c.isParent);

  return (
    <div style={{ padding: '32px', maxWidth: '860px', margin: '0 auto' }}>
      <Space style={{ marginBottom: 24 }}>
        <Link href="/settings">
          <Button icon={<ArrowLeftOutlined />} type="text">Back to Settings</Button>
        </Link>
      </Space>

      <Title level={2} style={{ marginBottom: 4 }}>Categories</Title>
      <Text type="secondary">Manage your income and expense categories.</Text>

      <Divider />

      {/* Add Category Form */}
      <Card
        title={<Space><PlusOutlined /> Add Category</Space>}
        style={{ marginBottom: 24, borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
      >
        <Form form={form} layout="inline" onFinish={handleAdd}
          initialValues={{ type: 'expense' }}
          style={{ flexWrap: 'wrap', gap: 8 }}>
          <Form.Item name="name" rules={[{ required: true, message: 'Name required' }]}>
            <Input placeholder="Category name" style={{ width: 200 }} />
          </Form.Item>
          <Form.Item name="type" rules={[{ required: true }]}>
            <Select style={{ width: 130 }}>
              <Select.Option value="expense">Expense</Select.Option>
              <Select.Option value="income">Income</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="parent">
            <Select style={{ width: 200 }} allowClear placeholder="Parent category (optional)"
              options={parentCategories.map(p => ({ label: p.name, value: p._id }))} />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={submitting} icon={<PlusOutlined />}>Add</Button>
          </Form.Item>
        </Form>
      </Card>

      {/* Hierarchy View */}
      <Card
        title="Category Hierarchy"
        style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
      >
        <Spin spinning={loading}>
          {parentCategories.length === 0 ? (
            <Empty description="No categories yet. Add one above." />
          ) : (
            <Row gutter={[16, 16]}>
              {parentCategories.map(parent => {
                const children = categories.filter(c => {
                  const pid = c.parent?._id || c.parent;
                  return pid && String(pid) === String(parent._id);
                });
                return (
                  <Col xs={24} sm={12} key={parent._id}>
                    <Card size="small" bordered style={{ borderRadius: 8, background: '#fafafa' }}
                      title={
                        <Space>
                          <FolderOutlined style={{ color: parent.type === 'income' ? '#52c41a' : '#ff4d4f' }} />
                          <Text strong>{parent.name}</Text>
                          <Tag color={parent.type === 'income' ? 'green' : 'red'} style={{ fontSize: 11 }}>
                            {parent.type}
                          </Tag>
                          {!parent.user && <Tag color="default" style={{ fontSize: 10 }}>System</Tag>}
                        </Space>
                      }
                    >
                      {children.length > 0 ? (
                        <List
                          size="small"
                          dataSource={children}
                          renderItem={child => (
                            <List.Item key={child._id} style={{ padding: '4px 0' }}>
                              <Space>
                                <TagOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
                                <Text style={{ fontSize: 13 }}>{child.name}</Text>
                              </Space>
                            </List.Item>
                          )}
                        />
                      ) : (
                        <Text type="secondary" style={{ fontSize: 12 }}>No subcategories</Text>
                      )}
                    </Card>
                  </Col>
                );
              })}
            </Row>
          )}
        </Spin>
      </Card>
    </div>
  );
};

export default CategorySettingsPage;
