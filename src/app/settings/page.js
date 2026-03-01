"use client";

import React from 'react';
import { Card, Typography, Row, Col, Space, Divider } from 'antd';
import { WalletOutlined, TagsOutlined, RightOutlined } from '@ant-design/icons';
import Link from 'next/link';

const { Title, Text } = Typography;

const settingCards = [
  {
    icon: <WalletOutlined style={{ fontSize: 24, color: '#1677ff' }} />,
    title: 'Wallets',
    description: 'Manage your payment wallets and balances.',
    href: '/settings/wallets',
    color: '#e6f4ff',
  },
  {
    icon: <TagsOutlined style={{ fontSize: 24, color: '#52c41a' }} />,
    title: 'Categories',
    description: 'Customize income and expense categories.',
    href: '/settings/categories',
    color: '#f6ffed',
  },
];

const SettingsPage = () => {
  return (
    <div style={{ padding: '32px', maxWidth: '860px', margin: '0 auto' }}>
      <Title level={2} style={{ marginBottom: 8 }}>Settings</Title>
      <Text type="secondary">Manage your account preferences and configurations.</Text>

      <Divider />

      <Row gutter={[16, 16]}>
        {settingCards.map((card) => (
          <Col xs={24} sm={12} key={card.href}>
            <Link href={card.href} style={{ textDecoration: 'none' }}>
              <Card
                hoverable
                style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
              >
                <Row align="middle" justify="space-between">
                  <Col>
                    <Space size={16} align="start">
                      <div style={{
                        width: 48, height: 48, borderRadius: 12,
                        background: card.color, display: 'flex',
                        alignItems: 'center', justifyContent: 'center',
                      }}>
                        {card.icon}
                      </div>
                      <div>
                        <Text strong style={{ fontSize: 16 }}>{card.title}</Text>
                        <div><Text type="secondary" style={{ fontSize: 13 }}>{card.description}</Text></div>
                      </div>
                    </Space>
                  </Col>
                  <Col>
                    <RightOutlined style={{ color: '#bfbfbf' }} />
                  </Col>
                </Row>
              </Card>
            </Link>
          </Col>
        ))}
      </Row>
    </div>
  );
};

export default SettingsPage;
