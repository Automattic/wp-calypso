import config from '@automattic/calypso-config';

// Local design copy, taken from each starter's own description, until the endpoint has a field
// for a starter's highlights. English only.
const HIGHLIGHTS: Record< string, string[] > = {
	'coffee-shop-roaster': [ 'Menu with prices', 'Online shop for beans', 'Hours and a map' ],
	'knitwear-shop-flagship-store': [
		'Full online store',
		'Repair bookings',
		'Visit page with a map',
	],
	dentist: [ 'Book button on every page', 'Treatments with prices', 'Emergency page' ],
	'yoga-studio': [ 'Weekly timetable', 'Book any class', 'Workshops and retreats' ],
	'ayurvedic-practitioner': [ 'Booking request form', 'Prices up front', 'Gift cards' ],
	'made-to-order-furniture-shop': [ 'Full online shop', 'Showroom bookings', 'Trade application' ],
	'coach-consultant': [ 'Book a session online', 'Fees up front', 'Credentials' ],
	'art-director-portfolio': [ 'Six case studies', 'Project prices', 'Enquiry form' ],
	'house-and-office-cleaning': [ 'Prices by home size', 'Office quote form', 'Service area map' ],
	'seafood-restaurant': [ 'Printed-style menu', 'Table requests', 'Private events' ],
	'patisserie-pre-orders': [ 'Pre-order shop', 'Pay at pickup', 'Daily menu' ],
	plumber: [ 'Call and Book on every page', 'Emergency page', 'Price ranges' ],
	'electrician-and-solar': [ 'Fixed-price quotes', 'Recent jobs with prices', 'After-hours help' ],
	'lawn-and-garden-care': [ 'Monthly care plans', 'Before-and-after projects', 'Quote form' ],
	'house-cleaning': [ 'Prices by home size', 'Room-by-room checklist', 'Quote form' ],
	'general-contractor': [ 'Before-and-after projects', 'Price ranges', 'Project form' ],
	'destination-wedding': [ 'Travel guide with a map', 'Weekend schedule', 'RSVP by household' ],
	'city-wedding': [ 'Printed invitation', 'Dinner choices', 'RSVP by household' ],
	'wedding-website': [ 'Live countdown', 'Hotels on a map', 'RSVP by household' ],
	'interview-podcast': [ 'Episodes with transcripts', 'Be-a-guest form', 'Merch shop' ],
	'shop-opening-soon': [ 'Opening countdown', 'Email signup', 'Pre-orders' ],
	'custom-cake-studio': [ 'Cakes by occasion', 'Pricing guide', 'Enquiry form' ],
	'author-and-speaker': [ 'Talk topics and dates', 'Booking form', 'Press kit' ],
	'crime-series-author': [ 'Books in reading order', 'Start-here page', 'Signed copies' ],
	'literary-novelist': [ 'Every edition', 'Free first chapter', 'Signed copies' ],
	'carpenter-remodeler': [ 'Free-quote button', 'Recent jobs', 'Town pages' ],
	'design-studio': [ 'Case studies up front', 'Fixed-fee services', 'Enquiry form' ],
};

export function getDemoHighlights( slug: string, locale: string ): string[] {
	if ( ! config.isEnabled( 'site-starters/demo-highlights' ) || locale !== 'en' ) {
		return [];
	}
	return HIGHLIGHTS[ slug ] ?? [];
}
