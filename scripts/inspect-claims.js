require('dotenv').config();
const mongoose = require('mongoose');

async function inspect() {
  await mongoose.connect(process.env.MONGODB_URI);
  const docs = await mongoose.connection.db.collection('claims').find({}).toArray();
  console.log(JSON.stringify(docs, null, 2));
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
