<?php

namespace App\Console\Commands;

use App\Support\WhatsAppReminder;
use Illuminate\Console\Command;

/** The WhatsApp messages as Meta must approve them, to submit once (SETUP.md, "Reminders on WhatsApp"). */
class WhatsAppTemplates extends Command
{
    protected $signature = 'whatsapp:templates';

    protected $description = 'Print the WhatsApp messages to submit to Meta for approval';

    public function handle(): int
    {
        $button = config('whatsapp.button');
        $this->line('Each one: category '.config('whatsapp.category').', language '.config('okjt.whatsapp.language', 'en').'.');
        $this->line('Footer: '.config('whatsapp.footer'));
        $this->line("Button (visit website, static): {$button['text']}, ".rtrim((string) config('app.frontend_url', config('app.url')), '/').$button['path']);
        foreach (config('whatsapp.templates') as $name => $template) {
            $this->newLine();
            $this->info($name);
            $this->line($template['body']);
            $this->line('Example: '.WhatsAppReminder::words($name, $template['example']));
        }

        return self::SUCCESS;
    }
}
