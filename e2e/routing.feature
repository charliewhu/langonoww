Feature: Language-scoped reading routes
	As a user
	I want the URL to select my Language section
	So that Spanish reading data lives under /es and old links still work

	Background:
		Given the application is loaded

	Scenario: Visiting the root redirects to the Spanish texts list
		When I navigate to '/'
		Then I am on the texts list
		And the link 'Add Text' is visible

	Scenario: Legacy texts list redirects to the Spanish texts list
		Given I add content 'legacy bookmark' 'hola amigo'
		When I navigate to '/texts'
		Then I am on the texts list
		And 'legacy bookmark' appears in the list

	Scenario: Legacy add text redirects to the Spanish add text page
		When I navigate to '/texts/add'
		Then I am on the add text page
		And the heading 'Add Text' is visible

	Scenario: Legacy words redirects to the Spanish words list
		Given I add content 'legacy words' 'hola amigo'
		When I navigate to '/words'
		Then I am on the words list

	Scenario: Legacy text and completion routes redirect to their Spanish equivalents
		Given I add content 'legacy text' 'hola amigo'
		When I navigate to '/es/texts'
		And I click 'legacy text'
		Then I am on the text page
		When I visit the legacy version of the current page
		Then I am on the text page
		And 'hola amigo' is visible
		When I complete the text
		Then I am on the completion summary for the text
		When I visit the legacy version of the current page
		Then I am on the completion summary for the text
		And the completion summary shows 0% unfamiliar

	Scenario Outline: Unsupported Language codes show not found
		When I navigate to <url>
		Then the not found page is shown

		Examples:
			| url            |
			| '/fr/texts'    |
			| '/bogus/texts' |
			| '/fr/words'    |

	Scenario: Navbar links stay within the Spanish Language section
		Given I add content 'nav' 'hola amigo'
		When I navigate to '/es/texts'
		And I open the words list
		Then I am on the words list
		And the word 'hola' shows 'hola - unknown - seen 0 times'
		When I open the texts list
		Then I am on the texts list
		When I open the words list
		And I click the link 'Langonow'
		Then I am on the texts list
		And 'nav' appears in the list
