require('dotenv').config();
const mongoose = require('mongoose');

async function migrate() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  const reqCol = db.collection('insurancerequests');
  const claimsCol = db.collection('claims');

  let reqUserFix = 0;
  let reqStatusFix = 0;
  let claimUserFix = 0;
  let claimContractFix = 0;

  const reqDocs = await reqCol.find({}).toArray();
  for (const d of reqDocs) {
    const set = {};

    if (typeof d.userId === 'string' && mongoose.Types.ObjectId.isValid(d.userId)) {
      set.userId = new mongoose.Types.ObjectId(d.userId);
      reqUserFix++;
    }

    if (typeof d.status === 'string' && d.status.toLowerCase() === 'accepted') {
      set.status = 'approved';
      reqStatusFix++;
    }

    if (Object.keys(set).length > 0) {
      await reqCol.updateOne({ _id: d._id }, { $set: set });
    }
  }

  const claimDocs = await claimsCol.find({}).toArray();
  for (const d of claimDocs) {
    const set = {};

    if (typeof d.userId === 'string' && mongoose.Types.ObjectId.isValid(d.userId)) {
      set.userId = new mongoose.Types.ObjectId(d.userId);
      claimUserFix++;
    }

    if (typeof d.contratId === 'string' && mongoose.Types.ObjectId.isValid(d.contratId)) {
      set.contratId = new mongoose.Types.ObjectId(d.contratId);
      claimContractFix++;
    }

    if (Object.keys(set).length > 0) {
      await claimsCol.updateOne({ _id: d._id }, { $set: set });
    }
  }

  console.log(
    JSON.stringify(
      {
        reqUserFix,
        reqStatusFix,
        claimUserFix,
        claimContractFix
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
}

migrate().catch(async (error) => {
  console.error(error);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
