# -*- coding: utf-8 -*-

from odoo import api, fields, models, _


class notification_mail_correspondence(models.Model):
    _name = 'notification.mail.correspondence'
    _description = "Notification Mail Correspondence"

    user_notification_id = fields.Many2one('user.notifications', 'User Notification ID', required=True)
    mail_sender = fields.Char(string='Sender')
    mail_subject = fields.Char(string='Subject')
    mail_body = fields.Text(string='Body')
    mail_to = fields.Char(string='To')
    mail_cc = fields.Char(string='Cc')


class user_notifications(models.Model):
    _name = 'user.notifications'
    _description = "User Notifications"

    user_id = fields.Many2one("res.users", "Users", required=True)
    short_description = fields.Char("Short Description")
    res_model = fields.Char("Res Model")
    res_id = fields.Char("Res Id")
    active = fields.Boolean("Active", default=True)
    notification_type = fields.Selection([('email', 'Email'), ('email_bounce', 'Email Bounce')], 'Notification Type', default='email')

    def clear_non_active_user_notification(self):
        self.env['user.notifications'].with_context(active_test=False).search([('active', '=', False)]).unlink()
        return True

    @api.model
    def get_notifications_count(self):
        uid = self.env.user.id
        count = self.env['user.notifications'].search_count([('user_id', '=', uid), ('active', '=', True)])
        return count or 0

    @api.model
    def get_notifications_data(self):
        uid = self.env.user.id
        notification_data = self.env['user.notifications'].search_read([('user_id', '=', uid), ('active', '=', True)])
        return notification_data

    @api.model
    def get_bounce_data(self, user_notification_id):
        cr = self._cr
        cr.execute("""SELECT mail_subject, mail_body 
            FROM notification_mail_correspondence WHERE user_notification_id = {0}
            """.format(user_notification_id))
        bounce_email_data = cr.fetchone()
        return bounce_email_data
