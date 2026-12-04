import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names, letting later Tailwind classes win. Used by components in components/ui. */
export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}
