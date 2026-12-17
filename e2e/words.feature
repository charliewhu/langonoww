Feature: Words viewer
	As a user
	I want to save words
	So that I can study them

	Background:
		Given the application is loaded
		And I am offline

	Scenario Outline: Upload text <title>
		Given I add content <title> <content>
		When I navigate to '/es/words'
		Then <content> is visible

		Examples:
			| title   | content                 |
			| 'hola'  | 'hola amigo como estas' |
			| 'adios' | 'adios mi amor'         |

	Scenario: New words start unseen
		Given I add content 'fresh' 'hola hola'
		When I navigate to '/es/words'
		Then the word 'hola' shows 'hola - unknown - seen 0 times'

	Scenario: Marking an unknown word known adds one sighting even when repeated in the text
		Given I add content 'seen' 'hola hola'
		When I navigate to '/es/texts'
		And I click 'seen'
		And I click 'hola'
		And I open the words list
		Then the word 'hola' shows 'hola - known - seen 1 time'

	Scenario: Cycling statuses and clearing to unknown do not increment seen counts
		Given I add content 'cycle' 'hola'
		When I navigate to '/es/texts'
		And I click 'cycle'
		And I click 'hola'
		And I click 'hola'
		And I click 'hola'
		And I open the words list
		Then the word 'hola' shows 'hola - unknown - seen 1 time'

	Scenario: Re-marking a word after clearing to unknown adds a sighting
		Given I add content 'remark' 'hola'
		When I navigate to '/es/texts'
		And I click 'remark'
		And I click 'hola'
		And I click 'hola'
		And I click 'hola'
		And I click 'hola'
		And I open the words list
		Then the word 'hola' shows 'hola - known - seen 2 times'

	Scenario: Completing a text adds an occurrence count to each word seen count
		Given I add content 'reading' 'hola amigo hola, hola!'
		When I navigate to '/es/texts'
		And I click 'reading'
		And I click 'amigo'
		And I click 'amigo'
		And I complete the text
		And I open the words list
		Then the word 'hola' shows 'hola - known - seen 3 times'
		And the word 'amigo' shows 'amigo - difficult - seen 2 times'
		And the words list contains only 'hola' and 'amigo'

	Scenario: Re-completing a text adds seen counts again and persists across reloads
		Given I add content 'reread' 'hola hola'
		When I navigate to '/es/texts'
		And I click 'reread'
		And I complete the text
		And I click the link 'Back to text'
		And I complete the text
		And I open the words list
		Then the word 'hola' shows 'hola - known - seen 4 times'
		When I reload
		Then the word 'hola' shows 'hola - known - seen 4 times'
