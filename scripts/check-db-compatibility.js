require('dotenv').config();
const mongoose = require('mongoose');

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;

  const validStatuses = ['pending', 'assessed', 'approved', 'rejected', 'active'];

  const reqDocs = await db.collection('insurancerequests').find({}).toArray();
  const claimDocs = await db.collection('claims').find({}).toArray();

  let badReqUserId = 0;
  let badReqStatus = 0;
  let badClaimUserId = 0;
  let badClaimContractId = 0;

  for (const d of reqDocs) {
    if (!(d.userId instanceof mongoose.Types.ObjectId)) {
      badReqUserId++;
    }
    if (!validStatuses.includes((d.status || '').toString().toLowerCase())) {
      badReqStatus++;
    }
  }

  for (const d of claimDocs) {
    if (!(d.userId instanceof mongoose.Types.ObjectId)) {
      badClaimUserId++;
    }
    if (!(d.contratId instanceof mongoose.Types.ObjectId)) {
      badClaimContractId++;
    }
  }

  console.log(
    JSON.stringify(
      {
        totalRequests: reqDocs.length,
        totalClaims: claimDocs.length,
        badReqUserId,
        badReqStatus,
        badClaimUserId,
        badClaimContractId
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
}

check().catch(async (error) => {
  console.error(error);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
