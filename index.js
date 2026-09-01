const dns = require("node:dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const express = require("express");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();
const app = express();

app.use(cors());
app.use(express.json());

const fs = require("fs");
const path = require("path");
const { createRemoteJWKSet, jwtVerify } = require("jose-cjs");

const uri = process.env.MONGODB_URI;
const port = process.env.PORT || 5000;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

const JWKS = createRemoteJWKSet(
  new URL(`${process.env.BASE_URL}/api/auth/jwks`)
)

const verifyToken = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header) {
    return res.status(401).json({ message: "Unauthorized" })
  }
  const token = header.split(' ')[1]
  if (!token) {
    return res.status(401).json({ message: "Unauthorized" })
  }
  try {
    const { payload } = await jwtVerify(token, JWKS)
    console.log(payload);
    next()
  } catch {
    return res.status(403).json({ message: "Forbidden" })
  }
}

async function run() {
  try {
    await client.connect();

    const database = client.db("drivly");

    const carsCollection = database.collection("cars");
    const bookingCollection = database.collection("bookings");
    const addCarsCollection = database.collection("AddCar");

    app.post("/car", verifyToken, async (req, res) => {
      const car = req.body;
      const _id = new ObjectId();
      car._id = _id;
      car.booking_count = 0;
      const result = await carsCollection.insertOne(car);
      await addCarsCollection.insertOne(car);
      console.log("Car Data", car);
      res.send(result);
    });

    app.get("/cars", async (req, res) => {
      const cars = await carsCollection.find().toArray();
      res.send(cars);
    });

    app.get("/cars/:id", async (req, res) => {
      const { id } = req.params;
      const car = await carsCollection.findOne({
        _id: new ObjectId(id),
      });

      res.json(car);
    });

    app.patch("/cars/:id", verifyToken, async (req, res) => {
      const { id } = req.params;
      const updatedData = req.body;
      delete updatedData.booking_count;
      const result = await carsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updatedData }
      );

      await addCarsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updatedData }
      );

      res.json(result);
    });

    app.delete("/cars/:id", verifyToken, async (req, res) => {
      const { id } = req.params;
      const result = await carsCollection.deleteOne({
        _id: new ObjectId(id),
      });

      await addCarsCollection.deleteOne({
        _id: new ObjectId(id),
      });
      res.json(result);
    });

    app.post("/booking", verifyToken, async (req, res) => {
      const bookingData = req.body;
      const result = await bookingCollection.insertOne(bookingData);
      await carsCollection.updateOne(
        { _id: new ObjectId(bookingData.car_id) },
        {
          $inc: {
            booking_count: 1,
          },
        }
      );
      await addCarsCollection.updateOne(
        { _id: new ObjectId(bookingData.car_id) },
        {
          $inc: {
            booking_count: 1,
          },
        }
      );
      res.json(result);
    });

    app.get("/booking/:userID", verifyToken, async (req, res) => {
      const { userID } = req.params;
      const result = await bookingCollection.find({ user_id: userID }).toArray(); // (mongoID: hereID in func)

      res.json(result);
    });

    app.delete("/booking/:id", verifyToken, async (req, res) => {
      const { id } = req.params;
      const booking = await bookingCollection.findOne({ _id: new ObjectId(id), });
      const result = await bookingCollection.deleteOne({ _id: new ObjectId(id), });

      await carsCollection.updateOne(
        { _id: new ObjectId(booking.car_id) },
        {
          $inc: {
            booking_count: -1,
          },
        }
      );

      await addCarsCollection.updateOne(
        { _id: new ObjectId(booking.car_id) },
        {
          $inc: {
            booking_count: -1,
          },
        }
      );

      res.json(result);
    });

    app.get("/add-car/:userID", verifyToken, async (req, res) => {
      const { userID } = req.params;
      const result = await addCarsCollection.find({ user_id: userID }).toArray();

      res.json(result);
    });

    app.get('/featured', async (req, res) => {
      const result = await carsCollection.find().limit(6).toArray();
      res.json(result);
    });

    await client.db("admin").command({ ping: 1 });

    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // await client.close();
  }
}

run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Welcome to the Drivly API!");
});

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});