import type { APIRoute } from 'astro';
import { publicationFeedResponse } from '../../lib/publication-feed';

export const GET: APIRoute = ({ site }) => publicationFeedResponse('knowledge', site);
