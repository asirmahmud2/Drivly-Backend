const dns = require("node:dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);


const express = require("express");
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const cors = require("cors");
const dotenv = require("dotenv");
dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());
const fs = require("fs");
const path = require("path");
const uri = process.env.MONGODB_URI;
const port = process.env.PORT || 5000;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    await client.connect();
    const database = client.db("drivly");
    const carsCollection = database.collection("cars");
    const bookingCollection = database.collection("bookings");
    const addCarsCollection = database.collection("AddCar");

    app.post('/car', async (req, res) => {
      const car = req.body;
      const result = await carsCollection.insertOne(car);
      console.log("Car Data", car);
      res.send(result);
    });

    app.get('/cars', async (req, res) => {
      const cars = await carsCollection.find().toArray();
      res.send(cars);
    });

    app.get('/cars/:id', async (req, res) => {
      const { id } = req.params;
      const car = await carsCollection.findOne({ _id: new ObjectId(id) });
      res.json(car);
    });

    app.patch('/cars/:id', async (req, res) => {
      const { id } = req.params;
      const updatedData = req.body;
      // console.log(updatedData);
      const result = await carsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updatedData }
      );
      res.json(result);
    });

    app.delete('/cars/:id', async (req, res) => {
      const { id } = req.params;
      const result = await carsCollection.deleteOne({ _id: new ObjectId(id) });
      res.json(result);
    })

    app.post("/booking", async (req, res) => {
      const bookingData = req.body;
      const result = await bookingCollection.insertOne(bookingData);
      await carCollection.updateOne(
        { _id: new ObjectId(bookingData.car_id) },
        {
          $inc: {
            booking_count: 1,
          },
        }
      );
      res.json(result);
    });
    
    app.get('/booking/:userID', async (req, res) => {
      const { userID } = req.params;
      const result = await bookingCollection.find({ user_id: userID }).toArray();  // whats on mongo db: what i am using here (mongo:here)
      res.json(result);
    })
    
    app.post("/add-car", async (req, res) => {
      const addCar = req.body;
      const result = await addCarsCollection.insertOne(addCar);
      
      res.json(result);
    });

    app.get('/add-car/:userID', async (req, res) => {
      const { userID } = req.params;
      const result = await addCarsCollection.find({ user_id: userID }).toArray();  // whats on mongo db: what i am using here (mongo:here)
      res.json(result);
    });

    app.patch('/add-car/:id', async (req, res) => {
      const { id } = req.params;
      const updatedData = req.body;
      // console.log(updatedData);
      const result = await addCarsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updatedData }
      );
      res.json(result);
    });


    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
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