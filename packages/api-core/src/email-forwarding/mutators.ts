import { wpcom } from '../wpcom-fetcher';
import type { UpdateEmailForwardResponse } from './types';

export function resendVerifyEmailForward(
	domainName: string,
	mailbox: string,
	destination: string
): Promise< void > {
	return wpcom.req.post(
		`/domains/${ encodeURIComponent( domainName ) }/email/${ encodeURIComponent(
			mailbox
		) }/${ encodeURIComponent( destination ) }/resend-verification`
	);
}

export function deleteEmailForward(
	domainName: string,
	mailbox: string,
	destination: string
): Promise< void > {
	return wpcom.req.post(
		`/domains/${ encodeURIComponent( domainName ) }/email/${ encodeURIComponent(
			mailbox
		) }/${ encodeURIComponent( destination ) }/delete`
	);
}

export function updateEmailForward(
	domainName: string,
	mailbox: string,
	destination: string,
	newDestination: string
): Promise< UpdateEmailForwardResponse > {
	return wpcom.req.post(
		`/domains/${ encodeURIComponent( domainName ) }/email/${ encodeURIComponent( mailbox ) }`,
		{
			destination,
			new_destination: newDestination,
		}
	);
}

export async function addEmailForwarder(
	domain: string,
	mailbox: string,
	destinations: string[],
	redirectUrl?: string
): Promise< void > {
	return wpcom.req.post( `/domains/${ encodeURIComponent( domain ) }/email/new`, {
		mailbox,
		destinations,
		redirect_url: redirectUrl,
	} );
}
