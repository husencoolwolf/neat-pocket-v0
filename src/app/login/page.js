'use client';

import { Card, Form, Input, Button, Typography } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useDispatch, useSelector } from 'react-redux';
import { loginUser } from '@/store/slices/authSlice';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { App } from 'antd';
import Link from 'next/link';

const { Title, Text } = Typography;

const LoginPage = () => {
  const dispatch = useDispatch();
  const router = useRouter();
  const { message } = App.useApp();
  const { loading, userInfo, error, success } = useSelector((state) => state.auth);

  useEffect(() => {
    if (success) {
      message.success('Login successful!');
      router.push('/dashboard');
    }
    if (error) {
      message.error(error);
    }
  }, [success, error, router]);

  const onFinish = (values) => {
    dispatch(loginUser(values));
  };

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: '100vh',
      backgroundColor: '#f0f2f5',
    }}>
      <Card style={{ width: 400 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <Title level={2}>Login</Title>
        </div>
        <Form
          name="normal_login"
          initialValues={{ remember: true }}
          onFinish={onFinish}
        >
          <Form.Item
            name="email"
            rules={[{ required: true, message: 'Please input your Email!' }]}
          >
            <Input prefix={<UserOutlined />} placeholder="Email" />
          </Form.Item>
          <Form.Item
            name="password"
            rules={[{ required: true, message: 'Please input your Password!' }]}
          >
            <Input
              prefix={<LockOutlined />}
              type="password"
              placeholder="Password"
            />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" style={{ width: '100%' }} loading={loading}>
              Log in
            </Button>
          </Form.Item>
          <div style={{ textAlign: 'center' }}>
            <Text type="secondary">Don't have an account? </Text>
            <Link href="/register">Register</Link>
          </div>
        </Form>
      </Card>
    </div>
  );
};

export default LoginPage;
