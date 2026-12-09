import { SectionHeader } from '../../../../components/section-header';
import type { SectionHeaderProps } from '../../../../components/section-header/types';

import './style.scss';

export function OverviewSectionHeader( props: Omit< SectionHeaderProps, 'level' | 'className' > ) {
	return <SectionHeader { ...props } level={ 3 } className="domain-overview-section-header" />;
}
