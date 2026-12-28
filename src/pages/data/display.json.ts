// The TV's playlist and its promo content, asked again by /display/ every two minutes.
import type { APIRoute } from 'astro';
import { displayPromo } from '../../lib/displayPromo';

export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await displayPromo()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
