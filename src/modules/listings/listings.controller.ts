import type { Request, Response } from "express";

const getAllListings = async (req: Request, res: Response) => {
    res.send('Hello from the listings controller!');
}

export default { getAllListings };