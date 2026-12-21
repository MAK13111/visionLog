require('./env');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { Account, Challenge, Session } = require('../../models/account');
const { Project } = require('../../models/project');

let mongoServer;

async function connectMemoryDb() {
  if (!mongoServer) {
    mongoServer = await MongoMemoryServer.create({
      instance: { ip: '127.0.0.1' },
    });
  }
  const uri = mongoServer.getUri();
  process.env.MONGO_URI = uri;
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(uri);
  }
  await Promise.all([Account.init(), Challenge.init(), Session.init(), Project.init()]);
  return uri;
}

async function clearMemoryDb() {
  if (mongoose.connection.readyState !== 1) return;
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map(collection => collection.deleteMany({})));
}

async function disconnectMemoryDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}

module.exports = { connectMemoryDb, clearMemoryDb, disconnectMemoryDb };
