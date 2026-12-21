<?php

namespace App\Http\Controllers\Api;

use App\Models\FeeAccessRequest;
use App\Models\JobPerson;
use App\Models\Payment;
use App\Support\KenyanPhone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\Rule;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * Who is paid what and by when, and the payments the brand made to them
 * directly. Mkreativity records them; it never holds or moves money.
 *
 *   GET    /payments            everyone with a fee: what reaches them, by when, what's paid, and its status
 *   POST   /payments            record a payment (owners and editors)
 *   DELETE /payments/{payment}  take back a payment recorded by mistake (kept in the history)
 *
 * Viewers who may not see the fees get the dates and the statuses, no amounts
 * and no M-Pesa numbers (each person gives theirs on their job page).
 */
class PaymentController extends Controller
{
    use ApiResponse, NotifiesWorkspace;

    public function index(Request $request): JsonResponse
    {
        $seesFees = FeeAccessRequest::allows($request->user());
        $today = now(config('app.local_timezone'))->toDateString();
        $people = JobPerson::with(['payments' => fn ($q) => $q->orderBy('paid_on')->orderBy('id')])->orderBy('id')->get()
            ->filter(fn (JobPerson $p) => $p->total_fee > 0)->values();

        $rows = $people->map(function (JobPerson $p) use ($seesFees, $today) {
            $paid = $p->payments->sum('amount');
            $status = $p->paymentStatus($paid, $today);
            $row = [
                'id' => $p->id, 'name' => $p->name, 'part' => $p->part, 'role' => $p->role,
                'pay_by' => $p->pay_by?->toDateString(), 'status' => $status,
                'paid_on' => $status === 'paid' ? $p->payments->last()?->paid_on?->toDateString() : null,
                'payments' => $p->payments->map(fn (Payment $pay) => array_filter([
                    'id' => $pay->id, 'paid_on' => $pay->paid_on->toDateString(), 'method' => $pay->method,
                    'amount' => $seesFees ? $pay->amount : null, 'reference' => $seesFees ? $pay->reference : null,
                    'wht_certificate' => $seesFees ? $pay->wht_certificate : null,
                ], fn ($v) => $v !== null))->values(),
            ];
            if ($seesFees) {
                $row += ['mpesa' => KenyanPhone::display($p->mpesa_number), 'total_fee' => $p->total_fee, 'tax_percent' => $p->tax_percent, 'tax_amount' => $p->tax_amount, 'net_fee' => $p->net_fee, 'paid' => $paid, 'left' => max(0, $p->net_fee - $paid)];
            }

            return $row;
        });

        return $this->successResponse([
            'sees_fees' => $seesFees,
            'people' => $rows,
            'totals' => $seesFees ? [
                'net' => $rows->sum('net_fee'), 'paid' => $rows->sum('paid'), 'left' => $rows->sum('left'),
            ] : null,
            'overdue' => $rows->where('status', 'overdue')->count(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'job_person_id' => ['required', 'integer', CurrentWorkspace::exists('job_people')],
            'amount' => 'required|integer|min:1|max:100000000',
            'paid_on' => ['required', 'date', 'before_or_equal:'.now(config('app.local_timezone'))->toDateString()],
            'method' => ['required', Rule::in(Payment::METHODS)],
            'reference' => 'nullable|string|max:60',
            'wht_certificate' => 'nullable|string|max:40',
        ], [
            'job_person_id.exists' => 'Choose someone on this job.',
            'amount.min' => 'Write the amount paid, in shillings.',
            'paid_on.before_or_equal' => 'The day it was paid can’t be in the future.',
        ]);
        $payment = Payment::create($data + ['recorded_by' => $request->user()->id]);
        $name = $payment->person->name;
        $this->notifyAdmin('PaymentRecorded', 'Payment recorded', "A payment to {$name} was recorded.", 'banknote', ['link' => '/dashboard/payments']);

        return $this->createdResponse($payment, "Payment to {$name} recorded.");
    }

    public function destroy(Payment $payment): JsonResponse
    {
        $payment->delete();

        return $this->deletedResponse('Payment taken off. It stays in the version history.');
    }
}
