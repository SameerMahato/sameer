import type { APIRoute } from 'astro';
import { signOut } from '../../server/auth.ts';

export const prerender = false;

export const POST: APIRoute = ({ cookies, redirect }) => {
	signOut(cookies);
	return redirect('/admin/login', 303);
};
