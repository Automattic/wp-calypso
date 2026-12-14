import styled from '@emotion/styled';
import { SitesAddNewSitePopover } from 'calypso/components/sites-add-new-site';
import './sites-dashboard-header.scss';

const PageHeader = styled.div( {
	backgroundColor: 'var( --studio-white )',
} );

const HeaderControls = styled.div( {
	marginBlock: 0,
	marginInline: 'auto',
	display: 'flex',
	flexDirection: 'row',
	alignItems: 'flex-start',
	fontWeight: 500,
	justifyContent: 'flex-end',
} );

const SitesDashboardHeader = () => {
	return (
		<PageHeader className="sites-dashboard-header">
			<HeaderControls>
				<SitesAddNewSitePopover showCompact context="sites-dashboard" />
			</HeaderControls>
		</PageHeader>
	);
};

export default SitesDashboardHeader;
