import config from '@automattic/calypso-config';
import {
	audio,
	calendar,
	cart,
	check,
	currencyDollar,
	envelope,
	file,
	formInput,
	gallery,
	gift,
	home,
	list,
	mapMarker,
	mobile,
	page,
	payment,
	people,
	receipt,
	store,
	tag,
	time,
} from '@wordpress/icons';
import type { ReactElement } from 'react';

type StarterHighlight = {
	icon: ReactElement;
	label: string;
};

// Local design copy from the starter descriptions until the endpoint provides highlights.
const HIGHLIGHTS: Record< string, StarterHighlight[] > = {
	'architecture-practice': [
		{ icon: gallery, label: 'Gallery of nine projects' },
		{ icon: list, label: 'Design stages and fees' },
		{ icon: formInput, label: 'Project inquiry with budget and timeline' },
	],
	'real-estate-agent-homelot': [
		{ icon: home, label: 'Listings with showing requests' },
		{ icon: formInput, label: 'Home valuation form' },
		{ icon: mapMarker, label: 'Neighborhood guide with a map' },
	],
	'church-faith-community': [
		{ icon: time, label: 'Service times and visitor guide' },
		{ icon: file, label: 'Sermon archive with notes' },
		{ icon: people, label: 'Group signups and prayer requests' },
	],
	'coffee-shop-roaster': [
		{ icon: list, label: 'Café menu and prices' },
		{ icon: cart, label: 'Shop for beans by size and grind' },
		{ icon: mapMarker, label: 'Opening hours and map' },
	],
	'knitwear-shop-flagship-store': [
		{ icon: store, label: 'Online store with sizes and colors' },
		{ icon: calendar, label: 'Repair bookings' },
		{ icon: mapMarker, label: 'Store map and opening hours' },
	],
	dentist: [
		{ icon: calendar, label: 'Booking form with dentist selection' },
		{ icon: receipt, label: 'Treatment fees and monthly plan' },
		{ icon: mobile, label: 'Tap to call for emergency care' },
	],
	'yoga-studio': [
		{ icon: calendar, label: 'Weekly class schedule' },
		{ icon: formInput, label: 'Bookings for individual classes' },
		{ icon: people, label: 'Workshops and retreats' },
	],
	'ayurvedic-practitioner': [
		{ icon: calendar, label: 'Booking requests by treatment' },
		{ icon: receipt, label: 'Treatment prices' },
		{ icon: gift, label: 'Gift cards ordered online' },
	],
	'made-to-order-furniture-shop': [
		{ icon: cart, label: 'Online shop with custom options' },
		{ icon: calendar, label: 'Bookings for showroom visits' },
		{ icon: formInput, label: 'Trade application form' },
	],
	'coach-consultant': [
		{ icon: calendar, label: 'Online booking for sessions' },
		{ icon: receipt, label: 'Session fees and what to expect' },
		{ icon: file, label: 'Professional credentials' },
	],
	'art-director-portfolio': [
		{ icon: gallery, label: 'Six case studies' },
		{ icon: tag, label: 'Project prices and day rates' },
		{ icon: formInput, label: 'Inquiry form with budget and timing' },
	],
	'house-and-office-cleaning': [
		{ icon: home, label: 'Home pricing by size' },
		{ icon: formInput, label: 'Requests for office quotes' },
		{ icon: mapMarker, label: 'Service area map' },
	],
	'seafood-restaurant': [
		{ icon: file, label: 'Downloadable menu with prices' },
		{ icon: calendar, label: 'Table requests by form or phone' },
		{ icon: people, label: 'Private events and set menus' },
	],
	'patisserie-pre-orders': [
		{ icon: cart, label: 'Pre-order shop by pickup day' },
		{ icon: payment, label: 'Pay at pickup' },
		{ icon: list, label: 'Daily menu with prices' },
	],
	plumber: [
		{ icon: mobile, label: 'Call and book from every page' },
		{ icon: page, label: 'Emergency page with next steps' },
		{ icon: receipt, label: 'Price ranges by service' },
	],
	'electrician-and-solar': [
		{ icon: tag, label: 'Fixed quotes for common jobs' },
		{ icon: gallery, label: 'Past jobs with final prices' },
		{ icon: mobile, label: 'After-hours help' },
	],
	'lawn-and-garden-care': [
		{ icon: calendar, label: 'Monthly care plans' },
		{ icon: gallery, label: 'Before and after photos' },
		{ icon: formInput, label: 'Project quote form' },
	],
	'house-cleaning': [
		{ icon: home, label: 'Home pricing by size' },
		{ icon: check, label: 'Room-by-room checklist' },
		{ icon: formInput, label: 'Cleaning quote form' },
	],
	'general-contractor': [
		{ icon: gallery, label: 'Before and after sliders' },
		{ icon: receipt, label: 'Price ranges and timelines' },
		{ icon: formInput, label: 'Project quote form' },
	],
	'destination-wedding': [
		{ icon: mapMarker, label: 'Travel map and hotel guide' },
		{ icon: calendar, label: 'Weekend schedule by day' },
		{ icon: envelope, label: 'Household RSVP links' },
	],
	'city-wedding': [
		{ icon: envelope, label: 'Print-style invitation' },
		{ icon: list, label: 'Dinner choices for each guest' },
		{ icon: people, label: 'Household RSVP links' },
	],
	'wedding-website': [
		{ icon: time, label: 'Live wedding countdown' },
		{ icon: mapMarker, label: 'Hotel map for guests' },
		{ icon: envelope, label: 'Household RSVP form' },
	],
	'interview-podcast': [
		{ icon: audio, label: 'Episode player and transcripts' },
		{ icon: formInput, label: 'Guest application form' },
		{ icon: cart, label: 'Merch shop' },
	],
	'shop-opening-soon': [
		{ icon: time, label: 'Countdown to opening day' },
		{ icon: envelope, label: 'Email signup for updates' },
		{ icon: cart, label: 'Pre-orders for the first batch' },
	],
	'custom-cake-studio': [
		{ icon: gallery, label: 'Cake gallery by occasion' },
		{ icon: tag, label: 'Flavor and pricing guide' },
		{ icon: formInput, label: 'Inquiry form with date and guest count' },
	],
	'author-and-speaker': [
		{ icon: calendar, label: 'Talk dates and topics' },
		{ icon: formInput, label: 'Speaking engagement booking form' },
		{ icon: file, label: 'Press kit' },
	],
	'crime-series-author': [
		{ icon: list, label: 'Books in reading order' },
		{ icon: page, label: '“Start here” guide for new readers' },
		{ icon: cart, label: 'Shop for signed copies' },
	],
	'literary-novelist': [
		{ icon: list, label: 'All editions on each book page' },
		{ icon: envelope, label: 'Free first chapter for subscribers' },
		{ icon: cart, label: 'Shop for signed copies' },
	],
	'carpenter-remodeler': [
		{ icon: formInput, label: 'Free quotes from every page' },
		{ icon: gallery, label: 'Recent jobs' },
		{ icon: mapMarker, label: 'Town pages for each service area' },
	],
	'design-studio': [
		{ icon: gallery, label: 'Project case studies' },
		{ icon: currencyDollar, label: 'Fixed-fee services' },
		{ icon: formInput, label: 'Inquiry form with budget and timeline' },
	],
};

export function getDemoHighlights( slug: string, locale: string ): StarterHighlight[] {
	if ( ! config.isEnabled( 'site-starters/demo-highlights' ) || locale !== 'en' ) {
		return [];
	}
	return HIGHLIGHTS[ slug ] ?? [];
}
