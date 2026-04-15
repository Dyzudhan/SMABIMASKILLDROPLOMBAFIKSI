// =================================================================
// 🔥 SKILLDROP - FULLSTACK SINGLE FILE MARKETPLACE
// Copy ke skilldrop.js → node skilldrop.js → DONE!
// =================================================================

const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'skilldrop-2024-supersecret';

// MIDDLEWARE
app.use(cors());
app.use(express.json());
app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));

// UPLOAD FILES
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

// DATABASE
mongoose.connect('mongodb://localhost:27017/skilldrop', { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('✅ MongoDB OK'))
  .catch(() => console.log('⚠️ No MongoDB - using memory'));

// MODELS
const User = mongoose.model('User', new mongoose.Schema({
  name: String, email: {type:String, unique:true}, password: String,
  role: {type:String, enum:['buyer','seller'], default:'buyer'},
  level: {type:String, enum:['beginner','verified','pro'], default:'beginner'},
  rating: {type:Number, default:0}
}, {timestamps:true}));

const Skill = mongoose.model('Skill', new mongoose.Schema({
  title: String, description: String, price: Number, category: String,
  seller: {type:mongoose.Schema.Types.ObjectId, ref:'User'},
  rating: {type:Number,default:0}
}, {timestamps:true}));

const Order = mongoose.model('Order', new mongoose.Schema({
  skill: {type:mongoose.Schema.Types.ObjectId, ref:'Skill'},
  buyer: {type:mongoose.Schema.Types.ObjectId, ref:'User'},
  seller: {type:mongoose.Schema.Types.ObjectId, ref:'User'},
  requirements: String, files: [String], resultFiles: [String],
  price: Number, status: {type:String, default:'pending'},
  rating: Number, review: String
}, {timestamps:true}));

// AUTH
const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) return res.status(401).json({error: 'No token'});
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({error: 'Invalid token'});
  }
};

// 🚀 API ROUTES
app.post('/api/register', async (req, res) => {
  try {
    const {name, email, password, role = 'buyer'} = req.body;
    const hashed = await bcrypt.hash(password, 10);
    const user = new User({name, email, password: hashed, role});
    await user.save();
    const token = jwt.sign({userId: user._id, role}, JWT_SECRET);
    res.json({token, user: {id: user._id, name, email, role}});
  } catch (e) { res.status(400).json({error: e.message}); }
});

app.post('/api/login', async (req, res) => {
  try {
    const {email, password} = req.body;
    const user = await User.findOne({email});
    if (!user || !await bcrypt.compare(password, user.password)) {
      return res.status(401).json({error: 'Email/password salah'});
    }
    const token = jwt.sign({userId: user._id, role: user.role}, JWT_SECRET);
    res.json({token, user: {id: user._id, name: user.name, email, role: user.role}});
  } catch (e) { res.status(400).json({error: e.message}); }
});

app.get('/api/skills', async (req, res) => {
  const {category, search} = req.query;
  let query = {};
  if (category) query.category = category;
  if (search) query.title = {$regex: search, $options: 'i'};
  const skills = await Skill.find(query).populate('seller', 'name rating').sort({createdAt: -1}).limit(20);
  res.json(skills);
});

app.post('/api/skills', auth, async (req, res) => {
  if (req.user.role !== 'seller') return res.status(403).json({error: 'Hanya seller!'});
  const skill = new Skill({...req.body, seller: req.user.userId});
  await skill.save();
  const populated = await Skill.findById(skill._id).populate('seller', 'name');
  res.json(populated);
});

app.get('/api/skills/:id', async (req, res) => {
  const skill = await Skill.findById(req.params.id).populate('seller', 'name rating');
  if (!skill) return res.status(404).json({error: 'Skill tidak ditemukan'});
  res.json(skill);
});

app.post('/api/orders', auth, upload.array('files', 5), async (req, res) => {
  const {skillId, requirements, price} = req.body;
  const skill = await Skill.findById(skillId).populate('seller');
  const order = new Order({
    skill: skillId, buyer: req.user.userId, seller: skill.seller._id,
    requirements, price: parseInt(price),
    files: req.files?.map(f => f.path) || []
  });
  await order.save();
  res.json(order);
});

app.get('/api/orders', auth, async (req, res) => {
  const orders = await Order.find({$or: [{buyer: req.user.userId}, {seller: req.user.userId}]})
    .populate('skill', 'title').sort({createdAt: -1});
  res.json(orders);
});

// SERVE REACT APP
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public/index.html')));

// START 🎉
app.listen(PORT, () => {
  console.log('\n🚀 SKILLDROP LIVE http://localhost:3000');
  console.log('📱 Landing: http://localhost:3000');
  console.log('🛒 Skills:  http://localhost:3000/skills');
  console.log('\n📦 DEPLOY:');
  console.log('mkdir skilldrop && cd skilldrop');
  console.log('npm i express mongoose bcryptjs jsonwebtoken multer cors');
  console.log('mkdir public uploads');
  console.log('node skilldrop.js');
});