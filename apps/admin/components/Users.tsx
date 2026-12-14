'use client';

import { useState } from 'react';
import { Plus, Edit, Trash2, Search } from 'lucide-react';
import { useCreateUserMutation, useDeleteUserMutation, useGetUsersPageQuery, useUpdateUserMutation } from '@/lib/adminApi';
import { PageHeader, Button, Badge, statusTone, Modal, Field, Input, Select } from '@bandhan/ui';

type User = import('@/lib/adminApi').AdminUser;
const PAGE_SIZE = 20;

export default function Users() {
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'buyer',
    status: 'active' as User['status'],
    emailVerified: false,
    isProfileComplete: false,
  });
  const { data, isLoading, isError, refetch } = useGetUsersPageQuery({
    page,
    limit: PAGE_SIZE,
    search: searchTerm.trim() || undefined,
  });
  const users = data?.users || [];
  const pagination = data?.pagination;
  const [createUser, { isLoading: isCreating }] = useCreateUserMutation();
  const [updateUser, { isLoading: isUpdating }] = useUpdateUserMutation();
  const [deleteUser] = useDeleteUserMutation();

  const resetForm = () => {
    setForm({ name: '', email: '', phone: '', role: 'buyer', status: 'active', emailVerified: false, isProfileComplete: false });
    setEditingUserId(null);
    setShowForm(false);
  };

  const handleEdit = (user: User) => {
    setForm({
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      emailVerified: user.emailVerified,
      isProfileComplete: user.isProfileComplete,
    });
    setEditingUserId(user.id);
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.email.trim()) return;
    try {
      if (editingUserId) {
        await updateUser({
          id: editingUserId,
          fullName: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          role: form.role,
          status: form.status,
          emailVerified: form.emailVerified,
          isProfileComplete: form.isProfileComplete,
        }).unwrap();
      } else {
        await createUser({
          fullName: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          role: form.role,
          status: form.status,
          emailVerified: form.emailVerified,
          isProfileComplete: form.isProfileComplete,
        }).unwrap();
      }
      resetForm();
    } catch (error) {
      console.error('Error saving user:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure?')) return;
    try { await deleteUser(id).unwrap(); } catch (error) { console.error('Error deleting user:', error); }
  };

  return (
    <div>
      <PageHeader
        title="User Management"
        subtitle="Manage marketplace, learner and job seeker accounts"
        actions={
          <Button onClick={() => setShowForm(true)} icon={<Plus size={16} />}>
            Add User
          </Button>
        }
      />

      <Modal
        open={showForm}
        onClose={resetForm}
        title={editingUserId ? 'Edit User' : 'Add User'}
        footer={
          <>
            <Button variant="secondary" onClick={resetForm}>Cancel</Button>
            <Button onClick={handleSubmit} loading={isCreating || isUpdating}>
              {editingUserId ? 'Save Changes' : 'Create User'}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Full name">
            <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Full name" />
          </Field>
          <Field label="Email">
            <Input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="Email" type="email" />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="Phone" />
          </Field>
          <Field label="Role">
            <Select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
              <option value="buyer">Buyer</option>
              <option value="seller">Seller</option>
              <option value="eventOwner">Event Owner</option>
              <option value="learner">Learner</option>
              <option value="jobSeeker">Job Seeker</option>
            </Select>
          </Field>
          <Field label="Status" className="md:col-span-2">
            <Select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as User['status'] })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
          <label className="flex items-center gap-2 text-sm text-[var(--bhn-text)]">
            <input type="checkbox" checked={form.emailVerified} onChange={(event) => setForm({ ...form, emailVerified: event.target.checked })} />
            Email verified
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--bhn-text)]">
            <input type="checkbox" checked={form.isProfileComplete} onChange={(event) => setForm({ ...form, isProfileComplete: event.target.checked })} />
            Profile complete
          </label>
        </div>
      </Modal>

      <div className="relative mb-4">
        <Search
          className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
          style={{ color: 'var(--bhn-text-soft)' }}
        />
        <input
          type="text"
          placeholder="Search by name or email..."
          value={searchTerm}
          className="bhn-input"
          style={{ paddingLeft: '2.25rem' }}
          onChange={(event) => {
            setSearchTerm(event.target.value);
            setPage(1);
          }}
        />
      </div>

      {isError ? (
        <div className="bhn-empty">
          <p className="bhn-empty-title">Could not load users</p>
          <p className="bhn-empty-desc">Account data may be unavailable. Retry before assuming there are no matching users.</p>
          <Button className="mt-3" variant="secondary" onClick={() => refetch()}>Retry</Button>
        </div>
      ) : isLoading ? (
        <div className="bhn-empty"><p className="bhn-empty-desc">Loading accounts…</p></div>
      ) : users.length === 0 ? (
        <div className="bhn-empty">
          <p className="bhn-empty-title">No users found</p>
          <p className="bhn-empty-desc">Try a different name or email.</p>
        </div>
      ) : (
        <div className="bhn-table-wrap">
          <table className="bhn-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Status</th>
                <th>Email</th>
                <th>Profile</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td className="font-medium">{user.name}</td>
                  <td>{user.email}</td>
                  <td>{user.phone || '—'}</td>
                  <td><Badge tone="brand">{user.role}</Badge></td>
                  <td><Badge tone={statusTone(user.status)}>{user.status}</Badge></td>
                  <td><Badge tone={user.emailVerified ? 'success' : 'warning'}>{user.emailVerified ? 'Verified' : 'Unverified'}</Badge></td>
                  <td><Badge tone={user.isProfileComplete ? 'success' : 'warning'}>{user.isProfileComplete ? 'Complete' : 'Incomplete'}</Badge></td>
                  <td>
                    <div className="flex gap-1">
                      <Button variant="secondary" size="icon" onClick={() => handleEdit(user)} icon={<Edit size={14} />} aria-label="Edit" />
                      <Button variant="danger" size="icon" onClick={() => handleDelete(user.id)} icon={<Trash2 size={14} />} aria-label="Delete" />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!isError && !isLoading && pagination && pagination.pages > 1 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--bhn-text-muted)]">
            Showing {(pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} accounts
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button>
            <Button variant="secondary" disabled={page >= pagination.pages} onClick={() => setPage((current) => Math.min(pagination.pages, current + 1))}>Next</Button>
          </div>
        </div>
      )}
    </div>
  );
}