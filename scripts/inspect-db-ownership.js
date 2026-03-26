require('dotenv').config();
const mongoose = require('mongoose');

async function inspect() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;

  const users = await db
    .collection('users')
    .find({}, { projection: { _id: 1, email: 1, fullName: 1, role: 1 } })
    .toArray();

  const requestsByUser = await db
    .collection('insurancerequests')
    .aggregate([
      {
        $group: {
          _id: '$userId',
          count: { $sum: 1 },
          statuses: { $addToSet: '$status' }
        }
      }
    ])
    .toArray();

  console.log('users');
  console.log(JSON.stringify(users, null, 2));
  console.log('requestsByUser');
  console.log(JSON.stringify(requestsByUser, null, 2));

  await mongoose.disconnect();
}

inspect().catch(async (error) => {
  console.error(error);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
