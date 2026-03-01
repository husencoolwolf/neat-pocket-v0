'use client';

import React, { useState } from 'react';
import { Card, Button, Modal, Space, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import TransactionList from '@/features/transactions/components/TransactionList';
import AddTransactionForm from '@/features/transactions/components/AddTransactionForm';
import EditTransactionForm from '@/features/transactions/components/EditTransactionForm';

const { Title } = Typography;

const TransactionsPage = () => {
  const [isAddModalVisible, setIsAddModalVisible] = useState(false);
  const [isEditModalVisible, setIsEditModalVisible] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState(null);

  const showAddModal = () => {
    setIsAddModalVisible(true);
  };

  const handleEdit = (transaction) => {
    setSelectedTransaction(transaction);
    setIsEditModalVisible(true);
  };

  const handleCancel = () => {
    setIsAddModalVisible(false);
    setIsEditModalVisible(false);
    setSelectedTransaction(null);
  };

  const handleAddFormFinish = () => {
    setIsAddModalVisible(false);
  };

  const handleEditFormFinish = () => {
    setIsEditModalVisible(false);
    setSelectedTransaction(null);
  };

  return (
    <div style={{ padding: '24px' }}>
      <Space style={{ marginBottom: '24px', width: '100%', justifyContent: 'space-between' }}>
        <Title level={2} style={{ margin: 0 }}>Transactions</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={showAddModal}>
          Add New Transaction
        </Button>
      </Space>

      <Card>
        <TransactionList onEdit={handleEdit} />
      </Card>

      <Modal
        title="Add New Transaction"
        open={isAddModalVisible}
        onCancel={handleCancel}
        footer={null}
      >
        <AddTransactionForm onFinish={handleAddFormFinish} />
      </Modal>

      <Modal
        title="Edit Transaction"
        open={isEditModalVisible}
        onCancel={handleCancel}
        footer={null}
      >
        {selectedTransaction && (
          <EditTransactionForm
            transaction={selectedTransaction}
            onFinish={handleEditFormFinish}
          />
        )}
      </Modal>
    </div>
  );
};

export default TransactionsPage;
