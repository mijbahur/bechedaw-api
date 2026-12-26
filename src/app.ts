import express, { type Express, type Request, type Response } from 'express';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './auth.ts';
import router from './routes/index.ts';

const app: Express = express();

app.all('/api/auth/*splat', toNodeHandler(auth));
app.use(express.json());
app.use('/api', router);

app.get('/', (req: Request, res: Response) => {
  res.send('Hello Worldddd!');
});

export default app;