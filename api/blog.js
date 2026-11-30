import {endpoint} from '../server/http.js';
import {database} from '../server/firestore.js';
import {readBlog} from '../server/blog.js';
export const createHandler = ({connect = database} = {}) => endpoint(['GET'],async req => readBlog(await connect(),req.query?.slug,req.query?.after));
export default createHandler();
