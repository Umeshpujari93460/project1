# -*- coding: utf-8 -*-

import os
import logging
from odoo import api, fields, models, _, tools
from odoo.http import request
from odoo.exceptions import AccessError, UserError
from odoo.addons.base.models.ir_actions_report import wkhtmltopdf_dpi_zoom_ratio

_logger = logging.getLogger(__name__)

class attachment_data(models.TransientModel):
    _name = "attachment.data"
    _description ="Temporary Attachment Data"
    
    file_data = fields.Binary(string='Data File')
    model = fields.Char("Model")
    

class ir_actions_report_inherited(models.Model):
    _inherit = 'ir.actions.report'
    
    @api.model
    def _build_wkhtmltopdf_args(
            self,
            paperformat_id,
            landscape,
            specific_paperformat_args=None,
            set_viewport_size=False):
        '''Build arguments understandable by wkhtmltopdf bin.

        :param paperformat_id: A report.paperformat record.
        :param landscape: Force the report orientation to be landscape.
        :param specific_paperformat_args: A dictionary containing prioritized wkhtmltopdf arguments.
        :param set_viewport_size: Enable a viewport sized '1024x1280' or '1280x1024' depending of landscape arg.
        :return: A list of string representing the wkhtmltopdf process command args.
        '''
        if landscape is None and specific_paperformat_args and specific_paperformat_args.get('data-report-landscape'):
            landscape = specific_paperformat_args.get('data-report-landscape')

        command_args = ['--disable-local-file-access']
        if set_viewport_size:
            command_args.extend(['--viewport-size', landscape and '1024x1280' or '1280x1024'])

        # Passing the cookie to wkhtmltopdf in order to resolve internal links.
        try:
            if request:
                command_args.extend(['--cookie', 'session_id', request.session.sid])
        except AttributeError:
            pass

        # Less verbose error messages
        command_args.extend(['--quiet'])

        # Build paperformat args
        if paperformat_id:
            if paperformat_id.format and paperformat_id.format != 'custom':
                command_args.extend(['--page-size', paperformat_id.format])

            if paperformat_id.page_height and paperformat_id.page_width and paperformat_id.format == 'custom':
                command_args.extend(['--page-width', str(paperformat_id.page_width) + 'mm'])
                command_args.extend(['--page-height', str(paperformat_id.page_height) + 'mm'])

            if specific_paperformat_args and specific_paperformat_args.get('data-report-margin-top'):
                command_args.extend(['--margin-top', str(specific_paperformat_args['data-report-margin-top'])])
            else:
                command_args.extend(['--margin-top', str(paperformat_id.margin_top)])

            if specific_paperformat_args and specific_paperformat_args.get('data-report-margin-bottom'):
                command_args.extend(['--margin-bottom', str(specific_paperformat_args['data-report-margin-bottom'])])
            else:
                command_args.extend(['--margin-bottom', str(paperformat_id.margin_bottom)])

            if specific_paperformat_args and specific_paperformat_args.get('data-report-margin-left'):
                command_args.extend(['--margin-left', str(specific_paperformat_args['data-report-margin-left'])])
            else:
                command_args.extend(['--margin-left', str(paperformat_id.margin_left)])

            if specific_paperformat_args and specific_paperformat_args.get('data-report-margin-right'):
                command_args.extend(['--margin-right', str(specific_paperformat_args['data-report-margin-right'])])
            else:
                command_args.extend(['--margin-right', str(paperformat_id.margin_right)])
            
            dpi = None
            if specific_paperformat_args and specific_paperformat_args.get('data-report-dpi'):
                dpi = int(specific_paperformat_args['data-report-dpi'])
            elif paperformat_id.dpi:
                if os.name == 'nt' and int(paperformat_id.dpi) <= 95:
                    _logger.info("Generating PDF on Windows platform require DPI >= 96. Using 96 instead.")
                    dpi = 96
                else:
                    dpi = paperformat_id.dpi
            if dpi:
                command_args.extend(['--dpi', str(dpi)])
                if wkhtmltopdf_dpi_zoom_ratio:
                    command_args.extend(['--zoom', str(96.0 / dpi)])

            if specific_paperformat_args and specific_paperformat_args.get('data-report-header-spacing'):
                command_args.extend(['--header-spacing', str(specific_paperformat_args['data-report-header-spacing'])])
            elif paperformat_id.header_spacing:
                command_args.extend(['--header-spacing', str(paperformat_id.header_spacing)])

            if not landscape and paperformat_id.orientation:
                command_args.extend(['--orientation', str(paperformat_id.orientation)])
            if paperformat_id.header_line:
                command_args.extend(['--header-line'])

        if landscape:
            command_args.extend(['--orientation', 'landscape'])

        return command_args

class ir_http_inherited(models.AbstractModel):
    _inherit = 'ir.http'
    
    def session_info(self):
        cr = self.env.cr
        user = request.env.user
        employee_id = False
        primary_color = user.company_id.primary_color
        secondary_color = user.company_id.secondary_color
        session_info_obj = super(ir_http_inherited,self).session_info()
        IrConfigSudo = self.env['ir.config_parameter'].sudo()
        if self.env.user.has_group('hr_xploria.group_hr_xploria_employee'):
            employee_id = self.env['employee.profile'].sudo().search([('user_id', '=', self.env.user.id)]).id
        session_info_obj.update({
             "is_admin": user._is_admin() or self.env.user.has_group('hr_xploria.group_hr_xploria_admin'),
             "is_hrms_employee": self.env.user.has_group('hr_xploria.group_hr_xploria_employee'),
             "employee_id": employee_id,
             # "display_switch_company_menu": False,
             "max_file_upload_size": int(IrConfigSudo.get_param('web.max_file_upload_size', default=300000,)),
             "supporting_document_file_limit": int(IrConfigSudo.get_param('supporting_document_file_limit', default=1000000,)),
             "reimburse_file_limit": int(IrConfigSudo.get_param('reimburse_file_limit', default=30720,)),
             "notice_period_days": int(IrConfigSudo.get_param('notice_period_days', default=90,)),
             'primary_color': primary_color,
             'secondary_color': secondary_color,
                                 })
        return session_info_obj
    
    @api.model
    def is_admin_loggedIn(self):
        if not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        return True

class EmailConfig:
    
    def getAdminEmail(self, cr):
        result = []
        cr.execute('''
                SELECT pt.name as name, pt.email as login
                FROM res_users res
                JOIN res_partner pt on pt.id = res.partner_id
                JOIN res_groups_users_rel rel on res.id = rel.uid
                JOIN res_groups grp on grp.id = rel.gid
                JOIN ir_module_category cat on cat.id = grp.category_id
                WHERE cat.name = 'HRMS' and grp.name in ('Administrator')
                ORDER BY res.id asc
        ''')
        admin_logins = cr.dictfetchall()
        if admin_logins :
            for admin_login in admin_logins:
                result.append(tools.formataddr((admin_login['name'], admin_login['login'] or u"False")))
        return result
    
    def get_server_config(self, cr):
        cr.execute("select id, smtp_user from ir_mail_server where name = 'Xploria Admin'")
        mail_server_result = cr.fetchone()
        return mail_server_result
    
    def get_server_email_address(self, cr):
        cr.execute("""SELECT key, value FROM ir_config_parameter WHERE key = 'custom.email.address' """)
        custom_email_address = cr.dictfetchone()
        if custom_email_address:
            custom_email_address = custom_email_address['value']
        else:
            custom_email_address ="Xploria Admin"
        return custom_email_address

    def get_pmo_email(self, cr):
        cr.execute("SELECT key, value FROM ir_config_parameter WHERE key = 'PMO MAIL'")
        pmo_email = cr.dicfetchone()
        if pmo_email:
            return pmo_email['value']
        else:
            return []


class WebBaseURL:
    
    def get_login_base_url(self,cr):
        cr.execute("""SELECT key, value FROM ir_config_parameter WHERE key = 'web.base.url' """)
        login_url = cr.dictfetchone()
        if login_url:
            login_url = login_url['value']
            return login_url
        else:
            return '' 


class MailServerInherited(models.Model):
    _inherit = 'ir.mail_server'

    def _get_test_email_addresses(self):
        self.ensure_one()
        # email_from = self.env.user.email
        email_from = self.smtp_user
        if not email_from:
            raise UserError(_('Please configure an email on the current user to simulate '
                              'sending an email message via this outgoing server'))
        return email_from, 'noreply@odoo.com'