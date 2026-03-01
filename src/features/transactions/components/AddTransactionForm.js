'use client';

import React, { useEffect } from 'react';
import { Form, Input, Button, Select, DatePicker, InputNumber, App } from 'antd';
import { useDispatch, useSelector } from 'react-redux';
import { createTransaction } from '@/store/slices/transactionSlice';
import { fetchCategories } from '@/store/slices/categorySlice';
import { fetchWallets } from '@/store/slices/walletSlice';
import { fetchUserSettings } from '@/store/slices/userSettingsSlice';
import { CURRENCIES } from '@/lib/currencies';
import useAuth from '@/components/useAuth';

const { Option } = Select;

const AddTransactionForm = ({ onFinish }) => {
  const [form] = Form.useForm();
  const dispatch = useDispatch();
  const { message } = App.useApp();
  const { loading, error } = useSelector((state) => state.transactions);
  const { user, loading: authLoading } = useAuth();
  const { categories, loading: categoriesLoading } = useSelector((state) => state.categories);
  const { wallets, loading: walletsLoading } = useSelector((state) => state.wallets);
  const { defaultCurrency } = useSelector((state) => state.userSettings);

  useEffect(() => {
    dispatch(fetchUserSettings());
    if (user?._id) {
      dispatch(fetchCategories());
      dispatch(fetchWallets());
    }
  }, [dispatch, user?._id, authLoading]);

  // Pre-fill currency with first wallet's currency OR user's default
  useEffect(() => {
    if (wallets?.length > 0) {
      form.setFieldValue('currency', wallets[0].currency);
    } else if (defaultCurrency) {
      form.setFieldValue('currency', defaultCurrency);
    }
  }, [wallets, defaultCurrency, form]);

  useEffect(() => {
    if (error) {
      message.error(`Error creating transaction: ${error.message || error}`);
    }
  }, [error]);

  const handleSubmit = async (values) => {
    if (!user?._id) {
      message.error('User not authenticated. Please log in.');
      return;
    }

    try {
      // Derive currency directly from the selected wallet (most reliable approach)
      const selectedWallet = wallets.find(w => w._id === values.wallet);
      const currency = selectedWallet?.currency || 'IDR';

      const resultAction = await dispatch(createTransaction({
        ...values,
        currency,
        date: values.date ? values.date.toISOString() : new Date().toISOString(),
      }));
      if (createTransaction.fulfilled.match(resultAction)) {
        message.success('Transaction added successfully!');
        form.resetFields();
        if (onFinish) onFinish();
      } else {
        message.error(`Failed to add transaction: ${resultAction.payload?.message || 'Unknown error'}`);
      }
    } catch (err) {
      message.error('An unexpected error occurred.');
    }
  };

  const categoryOptions = (() => {
    const parents = categories.filter(c => !c.parent && !c.parentId);
    const children = categories.filter(c => c.parent || c.parentId);
    return parents.map(p => ({
      label: p.name,
      options: [
        { label: `[Parent] ${p.name}`, value: p._id },
        ...children
          .filter(c => {
            const parentId = c.parent?._id || c.parent || c.parentId;
            return String(parentId) === String(p._id);
          })
          .map(c => ({ label: c.name, value: c._id }))
      ],
    }));
  })();

  return (
    <Form form={form} layout="vertical" onFinish={handleSubmit}
      initialValues={{ type: 'expense', date: null, currency: defaultCurrency || 'USD' }}>

      <Form.Item name="type" label="Type" rules={[{ required: true }]}>
        <Select>
          <Option value="income">Income</Option>
          <Option value="expense">Expense</Option>
        </Select>
      </Form.Item>

      <Form.Item name="amount" label="Amount" rules={[{ required: true, message: 'Please input the amount!' }]}>
        <InputNumber min={0} style={{ width: '100%' }}
          formatter={(value) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
          parser={(value) => value.replace(/,*/g, '')} />
      </Form.Item>

      <Form.Item name="currency" label="Currency" rules={[{ required: true }]}>
        <Select showSearch optionFilterProp="label"
          options={CURRENCIES.map(c => ({ label: `${c.symbol} ${c.code} — ${c.name}`, value: c.code }))} />
      </Form.Item>

      <Form.Item name="category" label="Category" rules={[{ required: true, message: 'Please select a category!' }]}>
        <Select showSearch placeholder="Select a category" loading={categoriesLoading}
          filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
          options={categoryOptions} />
      </Form.Item>

      <Form.Item name="wallet" label="Wallet" rules={[{ required: true, message: 'Please select a wallet!' }]}>
        <Select
          placeholder="Select a wallet"
          loading={walletsLoading}
          onChange={(walletId) => {
            // Auto-set currency to match the selected wallet's currency
            const selectedWallet = wallets.find(w => w._id === walletId);
            if (selectedWallet) form.setFieldValue('currency', selectedWallet.currency);
          }}
        >
          {wallets?.map((wallet) => (
            <Option key={wallet._id} value={wallet._id}>
              {wallet.name} ({wallet.currency})
            </Option>
          ))}
        </Select>
      </Form.Item>

      {/* Currency is derived from wallet — shown as read-only info */}
      <Form.Item name="currency" hidden><Input /></Form.Item>

      <Form.Item name="date" label="Date">
        <DatePicker style={{ width: '100%' }} />
      </Form.Item>

      <Form.Item name="description" label="Description">
        <Input.TextArea rows={2} />
      </Form.Item>

      <Form.Item>
        <Button type="primary" htmlType="submit" loading={loading} block>
          Add Transaction
        </Button>
      </Form.Item>
    </Form>
  );
};

export default AddTransactionForm;
