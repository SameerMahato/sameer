export const CLIENT_EVENTS = [
	'page_view',
	'project_view',
	'contact_form_start',
	'contact_form_submit',
	'resume_download',
	'linkedin_click',
	'github_click',
	'project_demo_click',
	'email_click',
	'external_link_click',
] as const;
export type ClientEvent = (typeof CLIENT_EVENTS)[number];
/** Recorded by the server only, after an enquiry is really stored. */
export const SUCCESS_EVENT = 'contact_form_success';

export const isUuid = (value: unknown): value is string =>
	typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
