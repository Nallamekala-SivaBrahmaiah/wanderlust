import { query } from '../config/db.js';

export interface PostData {
  _id: string;
  id: string;
  authorName: string;
  title: string;
  imageLink: string;
  categories: string[];
  description: string;
  isFeaturedPost: boolean;
  timeOfPost: Date;
  authorId: string;
}

function mapPostRow(row: any): PostData {
  return {
    _id: row.id,
    id: row.id,
    authorName: row.author_name,
    title: row.title,
    imageLink: row.image_link,
    categories: row.categories || [],
    description: row.description,
    isFeaturedPost: row.is_featured_post,
    timeOfPost: row.time_of_post,
    authorId: row.author_id,
  };
}

export async function createPost(data: {
  authorName: string;
  title: string;
  imageLink: string;
  categories: string[];
  description: string;
  isFeaturedPost?: boolean;
  authorId: string;
}): Promise<PostData> {
  const result = await query(
    `INSERT INTO posts (author_name, title, image_link, categories, description, is_featured_post, author_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      data.authorName,
      data.title,
      data.imageLink,
      data.categories,
      data.description,
      Boolean(data.isFeaturedPost),
      data.authorId,
    ]
  );
  return mapPostRow(result.rows[0]);
}

export async function findAllPosts(): Promise<PostData[]> {
  const result = await query(`SELECT * FROM posts ORDER BY time_of_post DESC`);
  return result.rows.map(mapPostRow);
}

export async function findFeaturedPosts(): Promise<PostData[]> {
  const result = await query(
    `SELECT * FROM posts WHERE is_featured_post = TRUE ORDER BY time_of_post DESC`
  );
  return result.rows.map(mapPostRow);
}

export async function findPostsByCategory(category: string): Promise<PostData[]> {
  const result = await query(
    `SELECT * FROM posts WHERE $1 = ANY(categories) ORDER BY time_of_post DESC`,
    [category]
  );
  return result.rows.map(mapPostRow);
}

export async function findLatestPosts(): Promise<PostData[]> {
  const result = await query(`SELECT * FROM posts ORDER BY time_of_post DESC`);
  return result.rows.map(mapPostRow);
}

export async function findPostById(id: string): Promise<PostData | null> {
  const result = await query(`SELECT * FROM posts WHERE id = $1 LIMIT 1`, [id]);
  if (result.rows.length === 0) return null;
  return mapPostRow(result.rows[0]);
}

export async function updatePostById(
  id: string,
  data: Partial<{
    authorName: string;
    title: string;
    imageLink: string;
    categories: string[];
    description: string;
    isFeaturedPost: boolean;
  }>
): Promise<PostData | null> {
  const fields: string[] = [];
  const values: any[] = [];
  let idx = 1;

  if (data.authorName !== undefined) {
    fields.push(`author_name = $${idx++}`);
    values.push(data.authorName);
  }
  if (data.title !== undefined) {
    fields.push(`title = $${idx++}`);
    values.push(data.title);
  }
  if (data.imageLink !== undefined) {
    fields.push(`image_link = $${idx++}`);
    values.push(data.imageLink);
  }
  if (data.categories !== undefined) {
    fields.push(`categories = $${idx++}`);
    values.push(data.categories);
  }
  if (data.description !== undefined) {
    fields.push(`description = $${idx++}`);
    values.push(data.description);
  }
  if (data.isFeaturedPost !== undefined) {
    fields.push(`is_featured_post = $${idx++}`);
    values.push(Boolean(data.isFeaturedPost));
  }

  if (fields.length === 0) {
    return findPostById(id);
  }

  values.push(id);
  const result = await query(
    `UPDATE posts SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values
  );
  if (result.rows.length === 0) return null;
  return mapPostRow(result.rows[0]);
}

export async function deletePostById(id: string): Promise<PostData | null> {
  const result = await query(`DELETE FROM posts WHERE id = $1 RETURNING *`, [id]);
  if (result.rows.length === 0) return null;
  return mapPostRow(result.rows[0]);
}

export async function findRelatedPostsByCategories(categories: string[]): Promise<PostData[]> {
  const result = await query(
    `SELECT * FROM posts WHERE categories && $1::text[] ORDER BY time_of_post DESC`,
    [categories]
  );
  return result.rows.map(mapPostRow);
}

export default {
  create: createPost,
  findAll: findAllPosts,
  findFeatured: findFeaturedPosts,
  findByCategory: findPostsByCategory,
  findLatest: findLatestPosts,
  findById: findPostById,
  updateById: updatePostById,
  deleteById: deletePostById,
  findRelatedByCategories: findRelatedPostsByCategories,
};
