import express, { type NextFunction, type Request, type Response } from "express"
import helmet from "helmet"
import cors from "cors"
import rateLimit from "express-rate-limit"
import { PORT } from "./config/config.service.js"
import { AppError, GlobalErrorHandler } from "./common/utils/globalErrorHandling.js"
import connectionDB from "./DB/connectionDB.js"
import { authRouter } from "./modules/auth/auth.controller.js"
import RedisService from "./DB/connection.redis.js"
import { userRouter } from "./modules/user/user.controller.js"
import { S3Service } from "./common/services/s3.service.js"
import { pipeline } from "stream/promises"
import { success_response } from "./common/utils/success.response.js"
import postRouter from "./modules/post/post.controller.js"

const app = express()
const port = PORT
const limiter = rateLimit({
    windowMs: 60 * 5 * 1000,
    limit: 30,
    skipSuccessfulRequests: true,
    message: {
        success: false,
        message: "too many requests"
    }
})
const bootstrap = async () => {


    app.use(express.json(), helmet(), cors(), limiter)


    await connectionDB()
    await RedisService.redisConnection()
    app.get("/", (req: Request, res: Response, next: NextFunction) => {
        res.status(200).json({ message: "haii" })
    })

    app.use("/auth", authRouter)
    app.use("/user", userRouter)
    app.use("/post",postRouter)

    app.get("/upload/signedUrl/*path", success_response(async (req: Request, res: Response, next: NextFunction) => {
        const { path } = req.params as { path: string[] }
        const key = path.join("/")

        const url = await new S3Service().getSignedUrl({ Key: key })
        console.log(url);

        return { data: url }
    }))

    app.get("/upload/*path", async (req: Request, res: Response, next: NextFunction) => {
        const { path } = req.params as { path: string[] }
        const key = path.join("/")

        const result = await new S3Service().getFile(key)
        const stream = result.Body as NodeJS.ReadableStream

        res.header("Content-type", result.ContentType)
        pipeline(stream, res)

    })

    app.get("/upload", success_response(async (req: Request, res: Response, next: NextFunction) => {
        const { folderName } = req.query as {folderName:string}
        const {Contents} = await new S3Service().getFiles(folderName)
        const data=Contents?.map((file)=>{
            return {key:file.Key}
        })
        return({data})
    }))

    app.get("/delete", success_response(async (req: Request, res: Response, next: NextFunction) => {
        const key=req.query.key as string
        const data = await new S3Service().deleteFile(key)
        return({data})
    }))

    app.get("/deleteFolder", success_response(async (req: Request, res: Response, next: NextFunction) => {
        const folderName=req.query.folderName as string
        const data = await new S3Service().deleteFolder(folderName)
        return({data})
    }))

    app.use("{/*demo}", (req: Request, res: Response, next: NextFunction) => {
        throw new AppError(`url:${req.originalUrl} with method:${req.method} not found`, 404);
    })
    app.use(GlobalErrorHandler);
    app.listen(port, () => {
        console.log(`app working on port:${port}`);
    })
}


export default bootstrap