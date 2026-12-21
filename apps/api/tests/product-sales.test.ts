import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/server';

describe('GET /api/reports/product-sales', () => {
  let token = '';

  it('requires authentication', async () => {
    const res = await request(app).get('/api/reports/product-sales');
    expect(res.status).toBe(401);
  });

  it('returns aggregated product sales for month and year periods', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@baogia.vn', password: '123456' });
    expect(login.status).toBe(200);
    token = login.body.data.token;

    const monthRes = await request(app)
      .get('/api/reports/product-sales?period=month&year=2026&month=12&page=1&limit=10')
      .set('Authorization', `Bearer ${token}`);

    expect(monthRes.status).toBe(200);
    expect(monthRes.body.success).toBe(true);
    expect(monthRes.body.data.period).toBe('month');
    expect(monthRes.body.data.year).toBe(2026);
    expect(monthRes.body.data.month).toBe(12);
    expect(Array.isArray(monthRes.body.data.rows)).toBe(true);
    expect(monthRes.body.data.rows.length).toBeLessThanOrEqual(10);
    expect(monthRes.body.data.pagination).toMatchObject({
      total: expect.any(Number),
      page: 1,
      limit: 10,
      totalPages: expect.any(Number),
    });
    expect(monthRes.body.data.summary).toMatchObject({
      totalQuantity: expect.any(Number),
      totalRevenue: expect.any(Number),
      uniqueProducts: expect.any(Number),
      totalOrders: expect.any(Number),
    });

    const yearRes = await request(app)
      .get('/api/reports/product-sales?period=year&year=2026')
      .set('Authorization', `Bearer ${token}`);

    expect(yearRes.status).toBe(200);
    expect(yearRes.body.success).toBe(true);
    expect(yearRes.body.data.period).toBe('year');
    expect(yearRes.body.data.month).toBeNull();
    expect(yearRes.body.data.summary.totalQuantity).toBeGreaterThanOrEqual(
      monthRes.body.data.summary.totalQuantity
    );
  });

  it('validates invalid month and year parameters', async () => {
    const badMonth = await request(app)
      .get('/api/reports/product-sales?period=month&year=2026&month=13')
      .set('Authorization', `Bearer ${token}`);
    expect(badMonth.status).toBe(400);

    const badYear = await request(app)
      .get('/api/reports/product-sales?period=year&year=1999')
      .set('Authorization', `Bearer ${token}`);
    expect(badYear.status).toBe(400);
  });
});
