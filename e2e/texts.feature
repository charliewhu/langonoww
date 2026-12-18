Feature: Persist uploaded text offline
	As a user
	I want my uploaded text to be saved locally
	So that I can access my content even when offline

	Background:
		Given the application is loaded
		And I am offline

	Scenario Outline: Upload text <title>
		Given I add content <title> <content>
		When I navigate to '/es/texts'
		Then <title> appears in the list

		Examples:
			| title   | content                 |
			| 'hola'  | 'hola amigo como estas' |
			| 'adios' | 'adios mi amor'         |

	Scenario Outline: Read <title> text
		Given I add content <title> <content>
		When I navigate to '/es/texts'
		And I click <title>
		Then <content> is visible

		Examples:
			| title   | content                 |
			| 'hola'  | 'hola amigo como estas' |
			| 'adios' | "j'avais une bierre"    |

	Scenario Outline: Reading words saves them to known word list
		Given I add content <title> <content>
		When I navigate to '/es/texts'
		And I click <title>
		Then my known words is 0

		When I complete the text
		Then my known words is 4

		Examples:
			| title  | content                 |
			| 'hola' | 'hola amigo como estas' |

	Scenario: Clicking a word cycles it through known, difficult and unknown
		Given I add content 'title' 'new content'
		When I navigate to '/es/texts'
		And I click 'title'
		Then my known words is 0
		And my difficult words is 0
		When I click 'new'
		Then my known words is 1
		And my difficult words is 0
		When I click 'new'
		Then my known words is 0
		And my difficult words is 1
		When I click 'new'
		Then my known words is 0
		And my difficult words is 0

	Scenario: Unfamiliar words are shown for each text and update as words become known
		Given I add content 'title' 'new content'
		When I navigate to '/es/texts'
		Then the 'title' row shows '2 unfamiliar · 100%'
		When I click 'title'
		Then the stat '2 unfamiliar · 100%' is shown
		When I click 'new'
		Then the stat '1 unfamiliar · 50%' is shown
		When I click 'new'
		Then the stat '2 unfamiliar · 100%' is shown
		When I click 'new'
		Then the stat '2 unfamiliar · 100%' is shown
		When I click 'content'
		Then the stat '1 unfamiliar · 50%' is shown
		When I complete the text
		Then the completion summary shows 0% unfamiliar
		When I click the link 'Back to text'
		Then the stat '0 unfamiliar · 0%' is shown
		When I open the texts list
		Then the 'title' row shows '0 unfamiliar · 0%'

	Scenario: Completing a text records completion and shows a Completed badge with the latest date
		Given I add content 'title' 'new content'
		When I navigate to '/es/texts'
		And I click 'title'
		And I complete the text
		Then the completion summary shows 0% unfamiliar
		When I click the link 'Back to text'
		Then the stat '0 unfamiliar · 0%' is shown
		And the 'Complete' button is visible
		When I open the texts list
		Then the 'title' row shows a Completed badge dated today
		And the 'title' row shows '0 unfamiliar · 0%'

	Scenario: Re-completing a text updates completion while keeping it Completed
		Given I add content 'reread' 'hola hola'
		When I navigate to '/es/texts'
		And I click 'reread'
		And I complete the text
		Then the completion summary shows 0% unfamiliar
		When I click the link 'Back to text'
		And I complete the text
		Then the completion summary shows 0% unfamiliar
		And the completion summary shows 0 newly known words
		When I open the texts list
		Then the 'reread' row shows a Completed badge dated today

	Scenario: Completed text stays completed after its words change and unfamiliar stats update
		Given I add content 'title' 'new content'
		When I navigate to '/es/texts'
		And I click 'title'
		And I complete the text
		Then the completion summary shows 0% unfamiliar
		When I click the link 'Back to text'
		And I click 'new'
		Then the stat '1 unfamiliar · 50%' is shown
		When I open the texts list
		Then the 'title' row shows a Completed badge dated today
		And the 'title' row shows '1 unfamiliar · 50%'

	Scenario: Completion summary keeps historical newly known words while live stats update after word changes
		Given I add content 'summary' 'hola amigo mundo'
		When I navigate to '/es/texts'
		And I click 'summary'
		And I complete the text
		Then I am on the completion summary for the text
		And the completion summary shows 3 newly known words
		And the completion summary shows 0 difficult words remaining
		And the completion summary shows 0% unfamiliar
		And the completion summary lists newly known words 'hola, amigo, mundo'
		When I click the link 'Back to text'
		Then I am on the text page
		And I click 'hola'
		Then the stat '1 unfamiliar · 33%' is shown
		When I open the words list
		Then the word 'hola' shows 'hola - difficult - seen 1 time'
		When I reload
		Then the word 'hola' shows 'hola - difficult - seen 1 time'
		When I directly visit the completion summary
		Then I am on the completion summary for the text
		And the completion summary shows 3 newly known words
		And the completion summary shows 1 difficult words remaining
		And the completion summary shows 33% unfamiliar
		And the completion summary lists newly known words 'hola, amigo, mundo'

	Scenario: Completion data persists across reloads
		Given I add content 'title' 'new content'
		When I navigate to '/es/texts'
		And I click 'title'
		And I complete the text
		Then the completion summary shows 0% unfamiliar
		When I open the texts list
		Then the 'title' row shows a Completed badge dated today
		When I reload
		Then the 'title' row shows a Completed badge dated today

	Scenario: Completing a text navigates to a summary of newly known and remaining difficult words
		Given I add content 'summary' 'uno dos dos tres, tres tres!'
		When I navigate to '/es/texts'
		And I click 'summary'
		And I click 'uno'
		And I click 'dos'
		And I click 'dos'
		And I complete the text
		Then I am on the completion summary for the text
		And the completion summary shows 1 newly known words
		And the completion summary shows 1 difficult words remaining
		And the completion summary shows 33% unfamiliar
		And the completion summary lists newly known words 'tres'

	Scenario: Completion summary links navigate back to the text and texts list
		Given I add content 'summary' 'hola amigo'
		When I navigate to '/es/texts'
		And I click 'summary'
		And I complete the text
		Then I am on the completion summary for the text
		When I click the link 'Back to text'
		Then I am on the text page
		And the 'Complete' button is visible
		When I complete the text
		Then I am on the completion summary for the text
		When I click the link 'Back to texts'
		Then I am on the texts list
		And 'summary' appears in the list

	Scenario: Refreshing the completion summary keeps showing the most recent results
		Given I add content 'summary' 'hola amigo'
		When I navigate to '/es/texts'
		And I click 'summary'
		And I click 'amigo'
		And I click 'amigo'
		And I complete the text
		Then the completion summary shows 1 newly known words
		And the completion summary shows 1 difficult words remaining
		And the completion summary shows 50% unfamiliar
		And the completion summary lists newly known words 'hola'
		When I reload
		Then I am on the completion summary for the text
		And the completion summary shows 1 newly known words
		And the completion summary shows 1 difficult words remaining
		And the completion summary shows 50% unfamiliar
		And the completion summary lists newly known words 'hola'

	Scenario: Directly visiting the completion summary renders the most recent results
		Given I add content 'summary' 'hola amigo'
		When I navigate to '/es/texts'
		And I click 'summary'
		And I click 'amigo'
		And I click 'amigo'
		And I complete the text
		Then I am on the completion summary for the text
		And the completion summary shows 1 newly known words
		And the completion summary shows 1 difficult words remaining
		And the completion summary shows 50% unfamiliar
		And the completion summary lists newly known words 'hola'
		When I open the texts list
		And I directly visit the completion summary
		Then I am on the completion summary for the text
		And the completion summary shows 1 newly known words
		And the completion summary shows 1 difficult words remaining
		And the completion summary shows 50% unfamiliar
		And the completion summary lists newly known words 'hola'

	Scenario: Directly visiting the completion summary of a never-completed text says so
		Given I add content 'draft' 'hola amigo'
		When I navigate to '/es/texts'
		And I click 'draft'
		Then I am on the text page
		When I directly visit the completion summary for the current text
		Then I am on the completion summary for the text
		And the completion summary shows the text has not been completed yet
		When I click the link 'Back to text'
		Then I am on the text page

	Scenario: Re-completing a text shows fresh completion summary results
		Given I add content 'reread' 'hola hola'
		When I navigate to '/es/texts'
		And I click 'reread'
		And I complete the text
		Then the completion summary shows 1 newly known words
		And the completion summary shows 0 difficult words remaining
		And the completion summary shows 0% unfamiliar
		And the completion summary lists newly known words 'hola'
		When I click the link 'Back to text'
		And I click 'hola'
		And I complete the text
		Then the completion summary shows 0 newly known words
		And the completion summary shows 1 difficult words remaining
		And the completion summary shows 100% unfamiliar
		And the completion summary lists no newly known words
