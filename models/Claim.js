const mongoose = require('mongoose');

const claimSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, index: true },
    device_id: { type: String, required: true, unique: true, index: true }
  },
  { timestamps: true }
);

module.exports = mongoose.models.Claim || mongoose.model('Claim', claimSchema);

