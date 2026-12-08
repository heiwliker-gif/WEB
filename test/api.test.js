require('dotenv').config();

const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const request = require('supertest');

const TEST_DB_NAME = `techshop_test_${process.pid}_${Date.now()}`;
const ADMIN_DATABASE = process.env.TECHSHOP_TEST_ADMIN_DATABASE || 'postgres';
let testDatabaseCreated = false;

process.env.TECHSHOP_DB_NAME = TEST_DB_NAME;
process.env.TECHSHOP_ADMIN_LOGIN = 'root@example.test';

const { app, initialize, close } = require('../server');
let customer;
let admin;
let product;

function createAdminClient() {
  return new Client({
    host: process.env.TECHSHOP_DB_HOST || 'localhost',
    port: Number(process.env.TECHSHOP_DB_PORT || 5432),
    database: ADMIN_DATABASE,
    user: process.env.TECHSHOP_DB_USER || 'postgres',
    password: process.env.TECHSHOP_DB_PASSWORD
  });
}

before(async () => {
  const client = createAdminClient();
  try {
    await client.connect();
    await client.query(`CREATE DATABASE "${TEST_DB_NAME}"`);
    testDatabaseCreated = true;
  } finally {
    await client.end().catch(() => {});
  }
  await initialize();
});

after(async () => {
  await close();
  if (!testDatabaseCreated) return;
  const client = createAdminClient();
  try {
    await client.connect();
    await client.query(`DROP DATABASE "${TEST_DB_NAME}" WITH (FORCE)`);
  } finally {
    await client.end().catch(() => {});
  }
});

test('авторизация, роли и оформление заказа с серверной ценой', async () => {
  const first = await request(app)
    .post('/api/register')
    .send({
      name: 'Первый пользователь',
      login: 'First.User@example.test',
      pass: 'password123'
    })
    .expect(201);
  assert.equal(first.body.role, 'customer');
  customer = first.body;

  const duplicate = await request(app)
    .post('/api/register')
    .send({ name: 'Повтор', login: 'FIRST.USER@example.test', pass: 'password123' })
    .expect(400);
  assert.match(duplicate.body.error, /уже зарегистрирован/);

  const invalid = await request(app)
    .post('/api/register')
    .send({
      name: 'Короткий пароль',
      login: 'short@example.test',
      pass: '123'
    })
    .expect(400);
  assert.match(invalid.body.error, /8 символов/);

  const adminResponse = await request(app)
    .post('/api/register')
    .send({
      name: 'Администратор',
      login: 'ROOT@example.test',
      pass: 'securepass123'
    })
    .expect(201);
  admin = adminResponse.body;
  assert.equal(admin.role, 'admin');

  const login = await request(app)
    .post('/api/login')
    .send({
      login: 'ROOT@example.test',
      pass: 'securepass123'
    })
    .expect(200);
  assert.equal(login.body.role, 'admin');

  await request(app).get('/api/analytics').set('Authorization', `Bearer ${customer.token}`).expect(403);
  await request(app).get('/api/analytics').set('Authorization', `Bearer ${admin.token}`).expect(200);

  const catalog = await request(app).get('/api/products?pageSize=48').expect(200);
  assert.ok(catalog.body.total >= 60, 'демо-каталог должен содержать не менее 60 товаров');
  product = catalog.body.items[0];
  const initialStock = Number(product.stock);
  const unitPrice = Number(product.price);
  assert.ok(initialStock > 0);

  const order = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${customer.token}`)
    .send({
      items: [{ productId: product.id, qty: 1, price: 1 }],
      shippingAddress: 'Тестовая улица 1',
      totalPrice: 1
    })
    .expect(201);
  assert.equal(Number(order.body.total_price), unitPrice);

  const updatedCatalog = await request(app).get('/api/products?pageSize=48').expect(200);
  const updatedProduct = updatedCatalog.body.items.find((item) => item.id === product.id);
  assert.equal(Number(updatedProduct.stock), initialStock - 1);

  const ownOrders = await request(app)
    .get('/api/orders')
    .set('Authorization', `Bearer ${customer.token}`)
    .expect(200);
  assert.equal(ownOrders.body.length, 1);
  const other = await request(app)
    .post('/api/register')
    .send({
      name: 'Другой пользователь',
      login: 'other@example.test',
      pass: 'password123'
    })
    .expect(201);
  const privateOrders = await request(app)
    .get('/api/orders')
    .set('Authorization', `Bearer ${other.body.token}`)
    .expect(200);
  assert.equal(privateOrders.body.length, 0);

  await request(app).post('/api/logout').set('Authorization', `Bearer ${customer.token}`).expect(200);
  await request(app).get('/api/me').set('Authorization', `Bearer ${customer.token}`).expect(401);
});
