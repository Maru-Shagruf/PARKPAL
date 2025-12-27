const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
const PORT = 3000;

mongoose.connect('mongodb://127.0.0.1:27017/parkpal');

app.use(express.json());
app.use(cors());

// --- SCHEMAS ---
const userSchema = new mongoose.Schema({ username: String, password: String, isAdmin: Boolean });
const spotSchema = new mongoose.Schema({
  label: String,
  details: String,
  available: Boolean,
  pricePerHour: { type: Number, default: 1, min: 1 }
});
const bookingSchema = new mongoose.Schema({
  userId: mongoose.Schema.Types.ObjectId,
  spotId: mongoose.Schema.Types.ObjectId,
  start: String,
  end: String,
  hours: { type: Number, default: 1 },
  totalPrice: { type: Number, default: 0 },
  userName: String,
  phone: String,
  carNumber: String
});

const User = mongoose.model('User', userSchema);
const Spot = mongoose.model('Spot', spotSchema);
const Booking = mongoose.model('Booking', bookingSchema);

// ---- AUTH ----
app.post('/api/register', async (req, res) => {
  const { username, password, isAdmin } = req.body;
  if (!username || !password) return res.status(400).json({ error: "Missing fields" });
  const exists = await User.findOne({ username });
  if (exists) return res.status(400).json({ error: "User exists" });
  await User.create({ username, password, isAdmin });
  res.json({ ok: true });
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: "Missing fields" });
  const user = await User.findOne({ username, password });
  if (!user) return res.status(400).json({ error: "Invalid credentials" });
  res.json({ user: { _id: user._id, username: user.username, isAdmin: user.isAdmin } });
});

// ---- SPOTS ----
app.get('/api/spots', async (_req, res) => {
  const spots = await Spot.find();
  res.json(spots);
});
app.post('/api/spots', async (req, res) => {
  let { label, details, available, pricePerHour } = req.body;
  pricePerHour = parseInt(pricePerHour, 10);
  if (!label || !details || !(pricePerHour >= 1)) return res.status(400).json({ error: "All fields required, price must be >= 1" });
  const spot = new Spot({ label, details, available, pricePerHour });
  await spot.save();
  res.json(spot);
});
app.put('/api/spots/:id', async (req, res) => {
  let { label, details, available, pricePerHour } = req.body;
  pricePerHour = parseInt(pricePerHour, 10);
  if (!label || !details || !(pricePerHour >= 1)) return res.status(400).json({ error: "All fields required, price >= 1" });
  const spot = await Spot.findByIdAndUpdate(
    req.params.id,
    { label, details, available, pricePerHour },
    { new: true }
  );
  res.json(spot);
});
app.delete('/api/spots/:id', async (req, res) => {
  await Spot.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

// ---- BOOKINGS ----
function calculateHours(start, end) {
  let [sh, sm] = start.split(':').map(Number), [eh, em] = end.split(':').map(Number);
  let startMins = sh * 60 + sm, endMins = eh * 60 + em;
  let mins = endMins - startMins;
  let hours = Math.ceil(mins / 60);
  return hours > 0 ? hours : 1;
}

app.post('/api/bookings', async (req, res) => {
  const { userId, spotId, start, end, userName, phone, carNumber } = req.body;
  if (!userId || !spotId || !start || !end || !userName || !phone || !carNumber)
    return res.status(400).json({ error: "All fields (user/car/time/info) are required" });

  const spot = await Spot.findById(spotId);
  if (!spot || !spot.available) return res.status(400).json({ error: 'Spot not available' });

  const hours = calculateHours(start, end);
  const totalPrice = spot.pricePerHour * hours;
  await Booking.create({ userId, spotId, start, end, hours, totalPrice, userName, phone, carNumber });
  await Spot.findByIdAndUpdate(spotId, { available: false });
  res.json({ ok: true, totalPrice, hours });
});

app.get('/api/bookings', async (req, res) => {
  const { userId } = req.query;
  const filter = userId ? { userId } : {};
  const bookings = await Booking.find(filter).populate('userId').populate('spotId');
  res.json(bookings);
});

app.delete('/api/bookings/:id', async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (booking) {
    await Spot.findByIdAndUpdate(booking.spotId, { available: true });
    await Booking.findByIdAndDelete(req.params.id);
  }
  res.json({ ok: true });
});

app.listen(PORT, () => console.log('Server running on http://localhost:' + PORT));
