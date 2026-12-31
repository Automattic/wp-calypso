import { setTimeout as sleep } from 'node:timers/promises';

const {
	GITHUB_TOKEN,
	GITHUB_REPOSITORY = 'Automattic/wp-calypso',
	SLACK_TOKEN,
	SLACK_DESIGN_CHANNEL,
	SLACK_EDITORIAL_CHANNEL,
	SLACK_TEAM_CHANNEL,
} = process.env;
const DRY_RUN = process.env.DRY_RUN !== 'false';
const LOOKBACK_DAYS = 7;

const [ owner ] = GITHUB_REPOSITORY.split( '/' );
const since = new Date( Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000 );

const LABELS_TO_CLEAN = [
	'[Status] Ready to Merge',
	'[Status] Needs Review',
	'[Status] Needs Team Review',
	'[Status] In Progress',
	'[Status] Needs Author Reply',
	'[Status] Needs Design',
	'[Status] Needs Design Review',
	'[Status] Design Input Requested',
	'[Status] Needs i18n Review',
	'[Status] String Freeze',
	'[Status] Needs Copy',
	'[Status] Needs Copy Review',
	'[Status] Editorial Input Requested',
	'[Status] Stale',
];

async function github( path, { method = 'GET', body, allow404 = false } = {} ) {
	if ( method !== 'GET' ) {
		// GitHub asks for a second between writes: https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api
		await sleep( 1000 );
	}
	const response = await fetch( `https://api.github.com/${ path }`, {
		method,
		headers: {
			Accept: 'application/vnd.github+json',
			Authorization: `Bearer ${ GITHUB_TOKEN }`,
			'X-GitHub-Api-Version': '2022-11-28',
		},
		body: body && JSON.stringify( body ),
		signal: AbortSignal.timeout( 30_000 ),
	} );
	if ( ! response.ok && ! ( allow404 && response.status === 404 ) ) {
		throw new Error( `GitHub answered ${ response.status } to ${ method } ${ path }` );
	}
	return response;
}

/**
 * Lists PRs, newest first by `sort`. With `recentOnly`, stops at the first PR older than the lookback window.
 */
async function listPulls( { state, sort, recentOnly = false } ) {
	// PRs can move to the next page while we read, so key them by number.
	const pulls = new Map();
	for ( let page = 1; ; page++ ) {
		const response = await github(
			`repos/${ GITHUB_REPOSITORY }/pulls?state=${ state }&sort=${ sort }&direction=desc&per_page=100&page=${ page }`
		);
		const batch = await response.json();
		for ( const pull of batch ) {
			if ( recentOnly && new Date( pull[ `${ sort }_at` ] ) < since ) {
				return [ ...pulls.values() ];
			}
			pulls.set( pull.number, { ...pull, labels: pull.labels.map( ( { name } ) => name ) } );
		}
		if ( batch.length < 100 ) {
			return [ ...pulls.values() ];
		}
	}
}

async function addLabel( { number }, label ) {
	console.log( `#${ number }: add "${ label }"` );
	if ( ! DRY_RUN ) {
		await github( `repos/${ GITHUB_REPOSITORY }/issues/${ number }/labels`, {
			method: 'POST',
			body: { labels: [ label ] },
		} );
	}
}

async function removeLabel( { number }, label ) {
	console.log( `#${ number }: remove "${ label }"` );
	if ( ! DRY_RUN ) {
		await github(
			`repos/${ GITHUB_REPOSITORY }/issues/${ number }/labels/${ encodeURIComponent( label ) }`,
			{ method: 'DELETE', allow404: true }
		);
	}
}

// https://docs.slack.dev/messaging/formatting-message-text/#escaping
const escapeSlack = ( text ) =>
	text.replaceAll( '&', '&amp;' ).replaceAll( '<', '&lt;' ).replaceAll( '>', '&gt;' );

async function postToSlack( { number, html_url: url, title, user }, channel, message ) {
	console.log( `#${ number }: post "${ message }"` );
	if ( DRY_RUN ) {
		return;
	}

	const link = `<${ url }|${ escapeSlack( title ) }>`;
	const author = escapeSlack( user?.login ?? 'unknown user' );
	const repo = `<https://github.com/${ GITHUB_REPOSITORY }|${ GITHUB_REPOSITORY }>`;
	const section = ( text ) => ( { type: 'section', text: { type: 'mrkdwn', text } } );
	const response = await fetch( 'https://slack.com/api/chat.postMessage', {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${ SLACK_TOKEN }`,
			'Content-Type': 'application/json; charset=utf-8',
		},
		body: JSON.stringify( {
			channel,
			text: `${ message } -- ${ link }`,
			blocks: [
				section( message ),
				{ type: 'divider' },
				section( `PR created by ${ author } in the ${ repo } repo.` ),
				{ type: 'divider' },
				{
					...section( link ),
					accessory: {
						type: 'button',
						text: { type: 'plain_text', text: 'Review' },
						url,
						action_id: 'button-action',
					},
				},
			],
			unfurl_links: false,
			unfurl_media: false,
		} ),
		signal: AbortSignal.timeout( 30_000 ),
	} );
	const { ok, error } = response.ok ? await response.json() : { error: response.status };
	if ( ! ok ) {
		throw new Error( `Slack answered ${ error }` );
	}
}

/**
 * Posts a message once per PR. The label marks it as sent, so it goes on first and comes off on failure.
 */
async function notifyOnce( pull, label, channel, message ) {
	if ( ! DRY_RUN && ! ( SLACK_TOKEN && channel ) ) {
		throw new Error( 'The Slack token or channel is missing' );
	}
	try {
		await addLabel( pull, label );
		await postToSlack( pull, channel, message );
	} catch ( error ) {
		await removeLabel( pull, label ).catch( ( { message: reason } ) => {
			throw new Error( `${ error.message }. Remove "${ label }" by hand to retry: ${ reason }` );
		} );
		throw error;
	}
}

// Logs a failure and lets the rest of the run go on, but makes the run fail at the end.
async function attempt( name, callback ) {
	try {
		await callback();
	} catch ( error ) {
		console.log( `::error::${ name }: ${ error.message }` );
		process.exitCode = 1;
	}
}

async function forEachPull( name, pulls, callback ) {
	for ( const pull of pulls ) {
		await attempt( `${ name } #${ pull.number }`, () => callback( pull ) );
	}
}

async function cleanLabels() {
	const pulls = await listPulls( { state: 'closed', sort: 'updated', recentOnly: true } );
	const recentlyClosed = pulls.filter( ( { closed_at } ) => new Date( closed_at ) >= since );
	await forEachPull( 'cleanLabels', recentlyClosed, async ( pull ) => {
		for ( const label of pull.labels.filter( ( name ) => LABELS_TO_CLEAN.includes( name ) ) ) {
			await removeLabel( pull, label );
		}
	} );
}

async function flagOss() {
	const label = 'OSS Citizen';
	const pulls = await listPulls( { state: 'all', sort: 'created', recentOnly: true } );
	const fromForks = pulls.filter(
		( { head, base, labels } ) =>
			head.repo?.full_name !== base.repo.full_name && ! labels.includes( label )
	);
	await forEachPull( 'flagOss', fromForks, async ( pull ) => {
		// GITHUB_TOKEN can only see public members.
		const { status } = await github(
			`orgs/${ owner }/public_members/${ pull.user?.login ?? 'ghost' }`,
			{ allow404: true }
		);
		if ( status === 404 ) {
			const message =
				'An external contributor submitted this PR. Be sure to go welcome them! :clap:';
			await notifyOnce( pull, label, SLACK_TEAM_CHANNEL, message );
		}
	} );
}

async function requestInput( name, { channel, requestedLabel, messages } ) {
	const pulls = await listPulls( { state: 'open', sort: 'created' } );
	await forEachPull( name, pulls, async ( pull ) => {
		const needed = Object.keys( messages ).filter( ( label ) => pull.labels.includes( label ) );
		if ( needed.length && ! pull.labels.includes( requestedLabel ) ) {
			const message = needed.map( ( label ) => messages[ label ] ).join( ' ' );
			await notifyOnce( pull, requestedLabel, channel, message );
		}
	} );
}

const notifyDesign = () =>
	requestInput( 'notifyDesign', {
		channel: SLACK_DESIGN_CHANNEL,
		requestedLabel: '[Status] Design Input Requested',
		messages: {
			'[Status] Needs Design':
				'Someone would be interested in input from the Design team on this topic.',
			'[Status] Needs Design Review': 'Someone is looking for a review from the design team.',
		},
	} );

const notifyEditorial = () =>
	requestInput( 'notifyEditorial', {
		channel: SLACK_EDITORIAL_CHANNEL,
		requestedLabel: '[Status] Editorial Input Requested',
		messages: {
			'[Status] Needs Copy':
				'Someone would be interested in input from the Editorial team on this topic.',
			'[Status] Needs Copy Review': 'Someone is looking for a review from the Editorial team.',
		},
	} );

for ( const task of [ cleanLabels, notifyDesign, notifyEditorial, flagOss ] ) {
	console.log( `${ task.name }${ DRY_RUN ? ' (dry run)' : '' }` );
	await attempt( task.name, task );
}
