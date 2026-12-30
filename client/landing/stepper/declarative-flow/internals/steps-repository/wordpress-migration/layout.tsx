import { Step } from '@automattic/onboarding';
import DocumentHead from 'calypso/components/data/document-head';
import {
	SitePreviewPanel,
	SiteWindow,
} from 'calypso/landing/stepper/declarative-flow/internals/components/site-preview-panel';
import type { ReactNode } from 'react';

/**
 * A view of the step: its text on one side, and on the other the site being copied, unless the view has something
 * of its own to show there.
 */
export function MigrationLayout( {
	title,
	sourceUrl,
	sourceAddress,
	panel,
	onBack,
	children,
}: {
	title: string;
	onBack?: () => void;
	sourceUrl: string;
	sourceAddress: string;
	panel?: ReactNode;
	children: ReactNode;
} ) {
	return (
		<>
			<DocumentHead title={ title } />
			<Step.WideLayout
				className="wordpress-migration-step"
				topBar={ <Step.TopBar leftElement={ onBack && <Step.BackButton onClick={ onBack } /> } /> }
			>
				<div className="wordpress-migration-step__split">
					<div className="wordpress-migration-step__main">{ children }</div>
					{ /* Before the migration is read, there's no site to show. */ }
					{ ( panel || sourceUrl ) && (
						<SitePreviewPanel>
							{ panel ?? <SiteWindow url={ sourceUrl } address={ sourceAddress } /> }
						</SitePreviewPanel>
					) }
				</div>
			</Step.WideLayout>
		</>
	);
}
