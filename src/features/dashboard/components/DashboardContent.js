'use client';

import React, { useEffect } from 'react';
import {
  Card, Col, Row, Statistic, Spin, Alert, Typography, Space, Tag, Tabs, Empty
} from 'antd';
import {
  ArrowUpOutlined, ArrowDownOutlined, WalletOutlined, RiseOutlined
} from '@ant-design/icons';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement,
  Title, Tooltip, Legend, ArcElement,
} from 'chart.js';
import { useDispatch, useSelector } from 'react-redux';
import { fetchTransactions } from '@/store/slices/transactionSlice';
import { fetchWallets } from '@/store/slices/walletSlice';
import { CURRENCIES, getCurrency, formatCurrency } from '@/lib/currencies';
import dayjs from 'dayjs';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

const { Text } = Typography;

// ── Wallet Card ──────────────────────────────────────────────────────────────
const WalletCard = ({ wallet }) => {
  const currency = getCurrency(wallet.currency);
  const isPositive = wallet.balance >= 0;
  return (
    <Card
      style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', height: '100%' }}
    >
      <Space size={12} align="start">
        <div style={{
          width: 44, height: 44, borderRadius: 10,
          background: isPositive ? '#f6ffed' : '#fff1f0',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0,
        }}>
          <WalletOutlined style={{ fontSize: 20, color: isPositive ? '#52c41a' : '#ff4d4f' }} />
        </div>
        <div>
          <Text type="secondary" style={{ fontSize: 12 }}>{wallet.name}</Text>
          <div style={{
            fontSize: 20, fontWeight: 700,
            color: isPositive ? '#3f8600' : '#cf1322',
            lineHeight: 1.4,
          }}>
            {currency.symbol} {Number(wallet.balance).toLocaleString(currency.locale, {
              minimumFractionDigits: ['IDR', 'JPY'].includes(wallet.currency) ? 0 : 2,
              maximumFractionDigits: ['IDR', 'JPY'].includes(wallet.currency) ? 0 : 2,
            })}
          </div>
          <Tag color="blue" style={{ marginTop: 4, fontSize: 11 }}>{wallet.currency}</Tag>
        </div>
      </Space>
    </Card>
  );
};

// ── Per-currency Income/Expense Stats ────────────────────────────────────────
const CurrencyStats = ({ transactions, currencyCode }) => {
  const currency = getCurrency(currencyCode);
  const filtered = transactions.filter(t => t.currency === currencyCode);
  const income = filtered.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const expense = filtered.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const net = income - expense;

  return (
    <Row gutter={16} style={{ marginBottom: 24 }}>
      <Col xs={24} sm={8}>
        <Card style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
          <Statistic
            title={<><ArrowUpOutlined style={{ color: '#52c41a' }} /> Total Income</>}
            value={formatCurrency(income, currencyCode)}
            styles={{ content: { color: '#3f8600', fontSize: 20 } }}
          />
        </Card>
      </Col>
      <Col xs={24} sm={8}>
        <Card style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
          <Statistic
            title={<><ArrowDownOutlined style={{ color: '#ff4d4f' }} /> Total Expenses</>}
            value={formatCurrency(expense, currencyCode)}
            styles={{ content: { color: '#cf1322', fontSize: 20 } }}
          />
        </Card>
      </Col>
      <Col xs={24} sm={8}>
        <Card style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
          <Statistic
            title={<><RiseOutlined style={{ color: net >= 0 ? '#52c41a' : '#ff4d4f' }} /> Net Savings</>}
            value={formatCurrency(Math.abs(net), currencyCode)}
            styles={{ content: { color: net >= 0 ? '#3f8600' : '#cf1322', fontSize: 20 } }}
            prefix={net < 0 ? '-' : ''}
          />
        </Card>
      </Col>
    </Row>
  );
};

// ── Monthly Bar Chart (per currency) ─────────────────────────────────────────
const MonthlyChart = ({ transactions, currencyCode }) => {
  const filtered = transactions.filter(t => t.currency === currencyCode);
  if (filtered.length === 0) return <Empty description="No transactions yet" />;

  const monthlyData = {};
  filtered.forEach(t => {
    const month = dayjs(t.date).format('MMM YYYY');
    if (!monthlyData[month]) monthlyData[month] = { income: 0, expense: 0 };
    if (t.type === 'income') monthlyData[month].income += t.amount;
    else monthlyData[month].expense += t.amount;
  });

  const labels = Object.keys(monthlyData).sort((a, b) => dayjs(a, 'MMM YYYY') - dayjs(b, 'MMM YYYY'));
  const currency = getCurrency(currencyCode);

  const data = {
    labels,
    datasets: [
      { label: 'Income', data: labels.map(m => monthlyData[m].income), backgroundColor: 'rgba(63, 134, 0, 0.65)', borderRadius: 6 },
      { label: 'Expenses', data: labels.map(m => monthlyData[m].expense), backgroundColor: 'rgba(207, 19, 34, 0.65)', borderRadius: 6 },
    ],
  };

  const options = {
    responsive: true, plugins: {
      legend: { position: 'top' },
      title: { display: true, text: `Monthly Income vs Expenses (${currencyCode})` },
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${currency.symbol} ${Number(ctx.raw).toLocaleString()}`,
        },
      },
    },
    scales: {
      y: { ticks: { callback: (v) => `${currency.symbol} ${Number(v).toLocaleString()}` } }
    },
  };

  return <Bar data={data} options={options} />;
};

// ── Expense Breakdown Doughnut ────────────────────────────────────────────────
const ExpenseBreakdownChart = ({ transactions, currencyCode }) => {
  const filtered = transactions.filter(t => t.currency === currencyCode && t.type === 'expense');
  const byCategory = {};
  filtered.forEach(t => {
    const name = t.category?.name || 'Uncategorized';
    byCategory[name] = (byCategory[name] || 0) + t.amount;
  });

  const labels = Object.keys(byCategory);
  if (labels.length === 0) return <Empty description="No expense data" />;

  const palette = ['#1677ff', '#52c41a', '#fa8c16', '#f5222d', '#722ed1', '#13c2c2', '#eb2f96', '#faad14'];
  const data = {
    labels,
    datasets: [{
      data: labels.map(l => byCategory[l]),
      backgroundColor: labels.map((_, i) => palette[i % palette.length]),
      borderWidth: 2,
    }],
  };
  const options = {
    responsive: true,
    plugins: {
      legend: { position: 'right' },
      title: { display: true, text: `Expense Breakdown (${currencyCode})` },
    },
  };
  return <Doughnut data={data} options={options} />;
};

// ── Main Dashboard ────────────────────────────────────────────────────────────
const DashboardContent = () => {
  const dispatch = useDispatch();
  const { transactions, loading: txLoading } = useSelector((s) => s.transactions);
  const { wallets, loading: walletsLoading } = useSelector((s) => s.wallets);

  useEffect(() => {
    dispatch(fetchTransactions());
    dispatch(fetchWallets());
  }, [dispatch]);

  // For old transactions without currency field, infer from their wallet
  const normalizedTransactions = (transactions || []).map(t => {
    if (t.currency) return t;
    const wallet = (wallets || []).find(w => String(w._id) === String(t.wallet));
    return { ...t, currency: wallet?.currency || 'IDR' };
  });

  // Determine which currencies are actively used
  const usedCurrencies = [...new Set(normalizedTransactions.map(t => t.currency).filter(Boolean))];

  if (txLoading || walletsLoading) {
    return <Spin size="large" style={{ display: 'block', margin: '80px auto' }} />;
  }

  const tabItems = usedCurrencies.map(code => {
    const currency = getCurrency(code);
    return {
      key: code,
      label: `${currency.symbol} ${code}`,
      children: (
        <div>
          <CurrencyStats transactions={normalizedTransactions} currencyCode={code} />
          <Row gutter={16}>
            <Col xs={24} lg={14}>
              <Card style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                <MonthlyChart transactions={normalizedTransactions} currencyCode={code} />
              </Card>
            </Col>
            <Col xs={24} lg={10}>
              <Card style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                <ExpenseBreakdownChart transactions={normalizedTransactions} currencyCode={code} />
              </Card>
            </Col>
          </Row>
        </div>
      ),
    };
  });

  return (
    <div style={{ padding: '24px 32px' }}>
      {/* Wallet Cards */}
      <div style={{ marginBottom: 8 }}>
        <Text style={{ fontSize: 16, fontWeight: 600 }}>My Wallets</Text>
      </div>
      <Row gutter={[16, 16]} style={{ marginBottom: 32 }}>
        {wallets?.length === 0 ? (
          <Col span={24}>
            <Card style={{ borderRadius: 12, textAlign: 'center' }}>
              <Empty description="No wallets yet. Go to Settings → Wallets to add one." />
            </Card>
          </Col>
        ) : wallets?.map(wallet => (
          <Col xs={24} sm={12} md={8} lg={6} key={wallet._id}>
            <WalletCard wallet={wallet} />
          </Col>
        ))}
      </Row>

      {/* Per-currency tabs */}
      {usedCurrencies.length === 0 ? (
        <Card style={{ borderRadius: 12, textAlign: 'center' }}>
          <Empty description="Add some transactions to see your financial overview." />
        </Card>
      ) : usedCurrencies.length === 1 ? (
        // Single currency: just render directly without tabs
        <div>
          <CurrencyStats transactions={normalizedTransactions} currencyCode={usedCurrencies[0]} />
          <Row gutter={16}>
            <Col xs={24} lg={14}>
              <Card style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                <MonthlyChart transactions={normalizedTransactions} currencyCode={usedCurrencies[0]} />
              </Card>
            </Col>
            <Col xs={24} lg={10}>
              <Card style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                <ExpenseBreakdownChart transactions={normalizedTransactions} currencyCode={usedCurrencies[0]} />
              </Card>
            </Col>
          </Row>
        </div>
      ) : (
        // Multiple currencies: use tabs
        <Card
          title="Financial Overview"
          style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
        >
          <Tabs items={tabItems} />
        </Card>
      )}
    </div>
  );
};

export default DashboardContent;