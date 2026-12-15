import { __experimentalText as Text } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Notice } from '../../../../components/notice';
import RouterLink from '../../../../components/router-link';

export interface DomainWithUnusedMailboxes {
	domain: string;
	unusedCount: number;
}

interface UnusedMailboxNoticeProps {
	domains: DomainWithUnusedMailboxes[];
}

const UnusedMailboxNotice = ( { domains }: UnusedMailboxNoticeProps ) => {
	if ( ! domains?.length ) {
		return null;
	}

	const count = domains.reduce( ( total, { unusedCount } ) => total + unusedCount, 0 );
	const title = sprintf(
		/* translators: %d is the number of free mailboxes */
		_n(
			'You have %d free mailbox waiting to be set up.',
			'You have %d free mailboxes waiting to be set up.',
			count
		),
		count
	);

	return (
		<Notice variant="info" title={ title }>
			<Stack direction="column" gap="lg">
				<Text as="p">
					{ __( 'Create your mailbox now and start using your custom email address.' ) }
				</Text>
				<Stack direction="column" gap="sm">
					{ domains.map( ( { domain } ) => (
						<Stack gap="sm" align="center" justify="space-between" key={ domain }>
							<RouterLink to="/emails/set-up-mailbox/$domain" params={ { domain } }>
								{ sprintf(
									// translators: %s is a domain name
									__( 'Set up mailbox for %s' ),
									domain
								) }
							</RouterLink>
						</Stack>
					) ) }
				</Stack>
			</Stack>
		</Notice>
	);
};

export default UnusedMailboxNotice;
