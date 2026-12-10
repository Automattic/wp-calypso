import {
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { setUpMailboxRoute } from '../../../../app/router/emails';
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
			<VStack spacing={ 4 }>
				<Text as="p">
					{ __( 'Create your mailbox now and start using your custom email address.' ) }
				</Text>
				<VStack spacing={ 2 }>
					{ domains.map( ( { domain } ) => (
						<HStack key={ domain }>
							<RouterLink to={ setUpMailboxRoute.to } params={ { domain } }>
								{ sprintf(
									// translators: %s is a domain name
									__( 'Set up mailbox for %s' ),
									domain
								) }
							</RouterLink>
						</HStack>
					) ) }
				</VStack>
			</VStack>
		</Notice>
	);
};

export default UnusedMailboxNotice;
