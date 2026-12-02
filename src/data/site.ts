export const site = {
	name: 'Sameer Mahato',
	role: 'Mobile Software Developer',
	location: 'Phagwara, Punjab, India',
	email: 'sameermahato793@gmail.com',
	linkedin: 'https://www.linkedin.com/in/sameer3131',
	github: 'https://github.com/SameerMahato',
	resume: '/resume/Sameer-Mahato-Resume.pdf',
} as const;

export const socialLinks = [
	{ label: 'LinkedIn', href: site.linkedin, icon: 'linkedin' },
	{ label: 'GitHub', href: site.github, icon: 'github' },
] as const;
