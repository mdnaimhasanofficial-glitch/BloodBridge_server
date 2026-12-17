import app from "./app.js";
import { connectDB } from "./src/config/db.js"
import dotenv from 'dotenv'
dotenv.config()


const start = async()=>{
    try{
        const PORT = process.env.PORT;
        await connectDB()
        console.log('Database connection successfully!');
        app.listen(PORT , ()=>{
            console.log(`Server is running on port ${PORT}`);
        })
    }catch(error){
        console.log(error);
    }
}

start()