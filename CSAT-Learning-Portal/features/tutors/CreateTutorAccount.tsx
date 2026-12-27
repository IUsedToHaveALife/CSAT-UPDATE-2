'use client';
import { useState } from 'react';
import { useAlert } from '@/components/ui/use-dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export function CreateTutorAccount({ onComplete }: { onComplete: () => void }) {
  const { alert: showAlert, AlertDialog } = useAlert();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleAddTutor(e: React.FormEvent) {
    e.preventDefault();
    if (!name || !email || !phone) return;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/admin/tutors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', name, email, phone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Có lỗi xảy ra');

      setName('');
      setEmail('');
      setPhone('');
      await showAlert({
        title: 'Tạo tài khoản thành công',
        description: 'Đã cấp tài khoản gia sư. Mật khẩu đăng nhập là số điện thoại.',
        variant: 'success',
      });
      onComplete();
    } catch (err) {
      await showAlert({
        title: 'Lỗi',
        description: err instanceof Error ? err.message : 'Chưa tạo được tài khoản.',
        variant: 'error',
      });
    }
    setIsSubmitting(false);
  }

  return (
    <>
      <AlertDialog />{' '}
      <Card>
        <CardHeader>
          <CardTitle>Thêm Gia Sư Mới (Cấp tài khoản)</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddTutor} className="flex flex-col sm:flex-row gap-4">
            <Input
              placeholder="Họ & Tên..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="max-w-xs"
              required
            />
            <Input
              placeholder="Email..."
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="max-w-xs"
              required
            />
            <Input
              placeholder="Số điện thoại (dùng làm mật khẩu)..."
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="max-w-xs"
              required
            />
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Đang tạo...' : 'Tạo Tài Khoản'}
            </Button>
          </form>
        </CardContent>
      </Card>{' '}
    </>
  );
}
