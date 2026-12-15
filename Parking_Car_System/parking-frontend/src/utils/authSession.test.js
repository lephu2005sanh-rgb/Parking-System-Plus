import { describe, expect, it } from 'vitest';
import { isStaffRole, landingAfterLogin, loginPathFor, persistSession, readSession, routeForRole } from './authSession';

const memory = () => {
  const m = new Map();
  return { setItem: (k, v) => m.set(k, String(v)), getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k), m };
};

describe('authSession', () => {
  it('phân biệt tài khoản nội bộ và khách', () => {
    expect(['ADMIN', 'ROLE_MANAGER', 'staff'].every(isStaffRole)).toBe(true);
    expect(isStaffRole('DRIVER')).toBe(false);
    expect(isStaffRole(null)).toBe(false);
  });

  it('trang chủ theo vai trò', () => {
    expect(routeForRole('ROLE_ADMIN')).toBe('/admin');
    expect(routeForRole('MANAGER')).toBe('/manager');
    expect(routeForRole('STAFF')).toBe('/staff');
    expect(routeForRole('DRIVER')).toBe('/account');
  });

  it('khu vực nội bộ dẫn về cổng nội bộ, khu vực khách về trang khách', () => {
    expect(loginPathFor(['STAFF', 'MANAGER', 'ADMIN'])).toBe('/portal/login');
    expect(loginPathFor(['ADMIN'])).toBe('/portal/login');
    expect(loginPathFor(['DRIVER'])).toBe('/login');
    expect(loginPathFor(undefined)).toBe('/login');
  });

  it('quay lại trang định vào nếu vai trò được phép, không thì về trang chủ vai trò', () => {
    expect(landingAfterLogin('MANAGER', '/manager/reports')).toBe('/manager/reports');
    expect(landingAfterLogin('ADMIN', '/staff/gate?x=1')).toBe('/staff/gate?x=1');
    expect(landingAfterLogin('STAFF', '/admin/users')).toBe('/staff');
    expect(landingAfterLogin('DRIVER', '/account/trips')).toBe('/account/trips');
    expect(landingAfterLogin('DRIVER', '/admin')).toBe('/account');
    expect(landingAfterLogin('ADMIN', '//evil.com')).toBe('/admin');
    expect(landingAfterLogin('ADMIN', undefined)).toBe('/admin');
  });

  it('đọc phản hồi đăng nhập và lưu đúng các khoá cũ', () => {
    const s = readSession({ token: 't', roles: ['ROLE_MANAGER'], userId: 2, username: 'manager', assignedBuildingId: 1, assignedBuildingName: 'FPT' });
    expect(s.role).toBe('MANAGER');
    const store = memory();
    expect(persistSession(s, store)).toBe('/manager');
    expect(store.getItem('token')).toBe('t');
    expect(store.getItem('role')).toBe('MANAGER');
    expect(store.getItem('assignedBuildingId')).toBe('1');
    expect(() => persistSession(readSession({}), store)).toThrow();
  });
});
