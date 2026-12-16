import { isAutomatticianQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';
import { PREVIEW_BUILD_FLAG } from 'calypso/landing/stepper/utils/build-wow';

/**
 * Whether the spec can build on a new preview site instead of a site the user already has:
 * for everyone with the flag `site-spec/preview-build`, and only for Automatticians without it.
 * `isLoading` is true while the Automattician check runs.
 * @param requested Whether the page needs a preview build, so the check runs only then.
 */
export function usePreviewBuildEnabled( requested: boolean ): {
	isEnabled: boolean;
	isLoading: boolean;
} {
	const isFlagEnabled = config.isEnabled( PREVIEW_BUILD_FLAG );
	const checksAutomattician = requested && ! isFlagEnabled;
	const { data: isAutomattician = false, isPending } = useQuery( {
		...isAutomatticianQuery(),
		enabled: checksAutomattician,
		retry: false,
		// The site-spec step decides once whether to open the interview, so the answer must not
		// change during it.
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	} );

	return {
		isEnabled: isFlagEnabled || ( checksAutomattician && isAutomattician ),
		isLoading: checksAutomattician && isPending,
	};
}
