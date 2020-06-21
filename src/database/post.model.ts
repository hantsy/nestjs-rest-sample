import { Document, Schema, SchemaTypes } from 'mongoose';
import { User } from './user.model';

export interface Post extends Document {
  readonly title: string;
  readonly content: string;
  readonly createdAt?: Date;
  readonly updatedAt?: Date;
  readonly createdBy?: string | User;
  readonly updatedBy?: string | User;
}

export const PostSchema = new Schema({
  title: SchemaTypes.String,
  content: SchemaTypes.String,
  createdAt: { type: SchemaTypes.Date, required: false },
  updatedAt: { type: SchemaTypes.Date, required: false },
  createdBy: { type: SchemaTypes.ObjectId, ref: 'User', required: false },
  updatedBy: { type: SchemaTypes.ObjectId, ref: 'User', required: false },
});
