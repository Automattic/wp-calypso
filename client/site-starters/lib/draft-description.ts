import config from '@automattic/calypso-config';

// Local design copy, pending editorial review in the starter content library.
const DESIGN_STUDIO_DESCRIPTION = `
<p>For independent designers and small studios who want the work to do the selling. Your name sits at poster size, case studies come first, services have clear fixed fees, and the enquiry form asks for budget and timing, so the emails you get are from people ready to hire you.</p>
<p>It suits a designer going freelance who wants a site on day one that shows their best five projects and what they charge. Starting prices on every service, and a form that asks for budget up front, mean fewer “how much for a logo?” emails.</p>
<p>It works for a studio of two or three, too. The stats row introduces the studio through years of experience, identities and people. If you book months ahead, “Next available” on the home page tells clients when you can start before they write.</p>
<h3>What's on it</h3>
<dl>
<dt>Home</dt><dd>Your name at poster size, three numbers and when you're next booking.</dd>
<dt>Selected work</dt><dd>Six projects as cards. Each one is a post in Work.</dd>
<dt>Services</dt><dd>Three services, each with a starting price and what's included.</dd>
<dt>Clients and a quote</dt><dd>A row of client names and one thing a client said.</dd>
<dt>Enquiries</dt><dd>“Start a project” asks for project type, start date, budget and a brief.</dd>
<dt>Project pages</dt><dd>A page for each piece of work, with its images and story.</dd>
</dl>`;

export function getDraftDescription( slug: string, locale: string, content: string ): string {
	if (
		config.isEnabled( 'site-starters/demo-description' ) &&
		locale === 'en' &&
		slug === 'design-studio'
	) {
		return DESIGN_STUDIO_DESCRIPTION;
	}
	return content;
}
