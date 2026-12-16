import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import AccountDeletionSection from '../../../../account/account-deletion/components/account-deletion-section';
import GravatarLogo from '../../../../account/profile/components/gravatar-logo';
import PersonalDetailsSection from '../../../../account/profile/components/personal-details-section';
import { useAuth } from '../../../../app/auth';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
import InlineSupportLink from '../../../../components/inline-support-link';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';

function GravatarProfileLink( { children }: { children?: React.ReactNode } ) {
	return (
		<span style={ { whiteSpace: 'nowrap' } }>
			<GravatarLogo />{ ' ' }
			<Link openInNewTab href="https://gravatar.com/profile">
				{ children }
			</Link>
		</span>
	);
}

export default function AccountScreen() {
	const { user } = useAuth();

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					description={
						<>
							{ createInterpolateElement(
								__(
									'Set the name, avatar, and details that identify you on WordPress.com. Most of them are also your <gravatar>Gravatar profile</gravatar>, shown on other sites when you comment with <email/>.'
								),
								{
									email: <strong>{ user.email }</strong>,
									gravatar: <GravatarProfileLink />,
								}
							) }{ ' ' }
							<InlineSupportLink supportContext="manage-profile" />
						</>
					}
				/>
			}
		>
			<PersonalDetailsSection />
			<AccountDeletionSection />
			<PerformanceTrackerStop />
		</PageLayout>
	);
}
