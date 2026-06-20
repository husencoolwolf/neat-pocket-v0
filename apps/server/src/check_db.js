import { connectDB } from './lib/db.js';
import { User } from './models/user.js';

async function main() {
  await connectDB();
  const users = await User.find({});
  console.log('\n================ DB USER INSPECTION ================');
  users.forEach(u => {
    console.log({
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      phone: u.phone,
      waVerified: u.waVerified,
      otpCode: u.otpCode,
      otpExpires: u.otpExpires
    });
  });
  console.log('====================================================\n');
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
