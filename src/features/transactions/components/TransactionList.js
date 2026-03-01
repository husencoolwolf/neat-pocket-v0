'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Table, Tag, Space, Button, App, Popconfirm } from 'antd';
import { fetchTransactions, deleteTransaction } from '@/store/slices/transactionSlice';
import { formatCurrency } from '@/lib/currencies';

const TransactionList = ({ onEdit }) => {
  const dispatch = useDispatch();
  const { message } = App.useApp();
  const { transactions, loading, error } = useSelector((state) => state.transactions);

  useEffect(() => {
    dispatch(fetchTransactions());
  }, [dispatch]);

  useEffect(() => {
    if (error) {
      message.error(error.message || 'Failed to fetch transactions');
    }
  }, [error]);

  const handleDelete = async (id) => {
    try {
      const resultAction = await dispatch(deleteTransaction(id));
      if (deleteTransaction.fulfilled.match(resultAction)) {
        message.success('Transaction deleted successfully!');
      } else {
        message.error(`Failed to delete transaction: ${resultAction.payload?.message || 'Unknown error'}`);
      }
    } catch (err) {
      message.error('An unexpected error occurred.');
      console.error('Failed to delete transaction:', err);
    }
  };

  const columns = [
    {
      title: 'Date',
      dataIndex: 'date',
      key: 'date',
      render: (text) => new Date(text).toLocaleDateString(),
    },
    {
      title: 'Type',
      dataIndex: 'type',
      key: 'type',
      render: (type) => (
        <Tag color={type === 'income' ? 'green' : 'red'}>
          {type.toUpperCase()}
        </Tag>
      ),
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      render: (amount, record) => formatCurrency(amount, record.currency),
    },
    {
      title: 'Category',
      dataIndex: 'category',
      key: 'category',
      render: (category) => category?.name || 'N/A',
    },
    {
      title: 'Description',
      dataIndex: 'description',
      key: 'description',
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_, record) => (
        <Space size="middle">
          <Button type="link" onClick={() => onEdit(record)}>Edit</Button>
          <Popconfirm
            title="Are you sure to delete this transaction?"
            onConfirm={() => handleDelete(record._id)}
            okText="Yes"
            cancelText="No"
          >
            <Button type="link" danger>Delete</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Table
      columns={columns}
      dataSource={transactions}
      rowKey="_id"
      loading={loading}
      pagination={{ pageSize: 10 }}
    />
  );
};

export default TransactionList;