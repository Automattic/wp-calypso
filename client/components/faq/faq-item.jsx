const FAQItem = ( { question, answer } ) => {
	return (
		<li className="faq__item">
			<h4 className="faq__question">{ question }</h4>
			<p className="faq__answer">{ answer }</p>
		</li>
	);
};

export default FAQItem;
